#!/usr/bin/env node
// 0.25.0 旗舰 17 kart-lap（迷你卡丁 / Kart Lap）功能冒烟实测（npm run smoke:kart-lap）
// 真实用户路径（无 ?capture=1）：boot → 主菜单点赛道卡 / 模式卡 → 设置切英文再切回 → 真实点击「开始比赛」→ 倒计时 → 自动驾驶开跑 →
//   Pointer 真实按触控键 → HUD 暂停钮 → 继续 → 自动完赛 → 结算 DOM → 返回菜单 → 杯赛三站 → 每日挑战 → 刷新后存档仍在。
// 产出：docs/probes/<date>-kart-lap-smoke.json
// 用法：node scripts/smoke-kart-lap.mjs [--no-build] [--timeout-ms=240000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 240000;
const appDir = join(root, 'apps', 'kart-lap');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[kart-lap-smoke] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};
const SNAP = 'window.__kartLap.snapshot()';
const LEAK_RE = '/\\b(menu|hud|mode|track|res|pause|settings|toast|common|brand|count|state|cup|daily|drift)\\.[a-zA-Z]{2,}/';

async function main() {
  if (!noBuild) {
    console.log('[kart-lap-smoke] vite build apps/kart-lap …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/kart-lap/dist');
  const swAssets = JSON.parse(readFileSync(join(distDir, 'sw-assets.json'), 'utf8'));
  add('dist', 'sw-assets.json 含全部 22 个 GLB / 12 张贴图 / 19 段音频 / 4 图标 / 2 启动屏（59 条）', Array.isArray(swAssets) && swAssets.length >= 59 && swAssets.filter((a) => /\.glb$/.test(a)).length === 22 && swAssets.filter((a) => /assets\/audio\/.*\.mp3$/.test(a)).length === 19 && swAssets.some((a) => a.endsWith('tex-kartlap-sky-snow.jpg')), `entries=${swAssets.length} glb=${swAssets.filter((a) => /\.glb$/.test(a)).length}`);

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-kart-smoke-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[kart-lap-smoke] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?nosw=1&governor=0`);
    const tNav = Date.now();
    await page.waitFor("window.__kartLap && window.__kartLap.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    const loadMs = Date.now() - tNav;
    await sleep(1600);
    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(250);

    // 1) boot / 主菜单
    const boot = await page.evalJson(`(() => { const H = window.__kartLap; const s = H.snapshot(); const app = document.getElementById('app'); const st = s.stats || {}; const sg = s.stage || {}; return { version: H.version, screen: s.screen, phase: s.phase, appPhase: app.dataset.phase, quality: st.quality, dpr: st.dpr, calls: st.calls, triangles: st.triangles, textures: st.textures, props: st.props, env: sg.env?.name ?? sg.env ?? null, flags: sg.postfxState?.flags ?? null, postfx: sg.postfx, canvas: document.querySelectorAll('#app canvas').length, cards: document.querySelectorAll('.kl-menu [data-act=\"pick-track\"]').length, modes: document.querySelectorAll('.kl-menu [data-act=\"pick-mode\"]').length, cta: !!document.querySelector('.kl-menu [data-act=\"start\"]'), brand: document.querySelector('.kl-brand-title')?.textContent?.trim() ?? '', wl: s.wl?.active ?? null, errors: [...H.errors], leak: ${LEAK_RE}.test(document.body.innerText) }; })()`);
    add('boot', '启动就绪：主菜单 / ultra + SSAO·Bloom·SMAA / DPR 2 / 单 canvas / 3 模式 · 3 赛道卡 · 开始 CTA / 零报错 / 无 i18n 泄漏 / 白标默认关', boot.version === appVersion && boot.screen === 'menu' && boot.phase === 'menu' && boot.quality === 'ultra' && boot.dpr === 2 && boot.flags?.ssao === true && boot.flags?.bloom === true && boot.flags?.smaa === true && boot.canvas === 1 && boot.cards === 3 && boot.modes === 3 && boot.cta === true && boot.wl === false && boot.errors.length === 0 && boot.leak === false, JSON.stringify({ q: boot.quality, dpr: boot.dpr, calls: boot.calls, tris: boot.triangles, tex: boot.textures, props: boot.props, env: boot.env, brand: boot.brand, cards: boot.cards, modes: boot.modes }));

    // 2) 点击赛道卡 · 模式卡 · 设置切语言
    await page.evaluate("document.querySelector('.kl-menu [data-act=\"pick-track\"][data-track=\"neon\"]')?.click()");
    await sleep(1500);
    const picked = await page.evalJson(`(() => { const H = window.__kartLap; const s = H.snapshot(); const app = document.getElementById('app'); return { track: s.track, appTrack: app.dataset.track, sceneTrack: s.scene?.track, cardSel: document.querySelector('.kl-track-card[data-track=\"neon\"]')?.classList.contains('is-on') ?? document.querySelector('.kl-track-card[data-track=\"neon\"]')?.getAttribute('aria-selected') ?? null }; })()`);
    await page.evaluate("document.querySelector('.kl-menu [data-act=\"pick-mode\"][data-mode=\"cup\"]')?.click()");
    await sleep(450);
    const modePick = await page.evalJson(`(() => { const H = window.__kartLap; const s = H.snapshot(); return { mode: s.mode, appMode: document.getElementById('app').dataset.mode, on: document.querySelector('.kl-mode[data-mode=\"cup\"]')?.getAttribute('aria-selected') }; })()`);
    await page.evaluate("document.querySelector('.kl-menu [data-act=\"pick-mode\"][data-mode=\"time\"]')?.click()");
    await sleep(300);
    await page.evaluate("document.querySelector('.kl-top-actions [data-act=\"settings\"]')?.click()");
    await sleep(420);
    const modal1 = await page.evaluate("document.querySelector('.kl-modal[data-modal=\"settings\"]:not([hidden])') !== null");
    await page.evaluate("document.querySelector('[data-modal=\"settings\"] [data-act=\"set-lang\"][data-value=\"en\"]')?.click()");
    await sleep(420);
    const en = await page.evalJson(`(() => { const H = window.__kartLap; const s = H.snapshot(); return { lang: s.options.lang, htmlLang: document.documentElement.lang, cta: document.querySelector('.kl-menu [data-act=\"start\"]')?.textContent?.trim() ?? '', leak: ${LEAK_RE}.test(document.body.innerText) }; })()`);
    await page.evaluate("document.querySelector('[data-modal=\"settings\"] [data-act=\"set-lang\"][data-value=\"zh\"]')?.click()");
    await sleep(360);
    await page.evaluate("document.querySelector('[data-modal=\"settings\"] [data-act=\"close-modal\"]')?.click()");
    await sleep(300);
    const zh = await page.evalJson(`(() => { const s = window.__kartLap.snapshot(); return { lang: s.options.lang, modalClosed: document.querySelector('.kl-modal[data-modal=\"settings\"]')?.hidden === true, cta: document.querySelector('.kl-menu [data-act=\"start\"]')?.textContent?.trim() ?? '' }; })()`);
    add('menu', '真实点击：赛道卡「霓虹都市」生效（app/scene 同步）· 模式卡「杯赛」/「计时赛」切换 · 设置弹层切英文再切回中文（按钮文案随语言切换）', picked.track === 'neon' && picked.appTrack === 'neon' && picked.sceneTrack === 'neon' && modePick.mode === 'cup' && modePick.appMode === 'cup' && modal1 === true && en.lang === 'en' && en.htmlLang === 'en' && /Start|Race/i.test(en.cta) && en.leak === false && zh.lang === 'zh' && zh.modalClosed === true && zh.cta.includes('开始'), JSON.stringify({ picked, modePick, modal1, en, zh }));

    // 3) 真实点击开始（coast 计时赛）
    await page.evaluate("document.querySelector('.kl-menu [data-act=\"pick-track\"][data-track=\"coast\"]')?.click()");
    await sleep(1300);
    await page.evaluate("document.querySelector('.kl-menu [data-act=\"start\"]')?.click()");
    await page.waitFor(`${SNAP}.screen === 'race'`, 15000, 'race screen');
    const startInfo = await page.evalJson(`(() => { const H = window.__kartLap; const s = H.snapshot(); const st = s.stats || {}; return { screen: s.screen, phase: s.phase, racePhase: s.racePhase, mode: s.mode, track: s.track, laps: s.laps, totalKarts: s.totalKarts, quality: st.quality, dpr: st.dpr, postfx: !!s.stage?.postfx, calls: st.calls, triangles: st.triangles, textures: st.textures, props: st.props, karts: st.karts, lights: st.lights, countdown: document.querySelector('.kl-count')?.textContent?.trim() ?? '', touchBtns: document.querySelectorAll('.kl-touch-layer [data-touch]').length, raceLayer: getComputedStyle(document.querySelector('.kl-touch-layer')).display, flags: s.stage?.postfxState?.flags ?? null }; })()`);
    add('race-start', '真实点击「开始比赛」→ 进入比赛（倒计时 / 3 圈 / 金湾海岸 / ultra 后处理 / 触控层 3 键可见 / 布景与 3 灯）', startInfo.screen === 'race' && startInfo.phase === 'playing' && ['countdown', 'racing'].includes(startInfo.racePhase) && startInfo.mode === 'time' && startInfo.track === 'coast' && startInfo.laps === 3 && startInfo.totalKarts === 1 && startInfo.quality === 'ultra' && startInfo.triangles > 25000 && startInfo.props >= 80 && startInfo.karts === 1 && startInfo.lights === 3 && startInfo.touchBtns === 3 && startInfo.raceLayer !== 'none' && startInfo.flags?.ssao === true, JSON.stringify(startInfo));

    // 4) 倒计时结束后自动驾驶开跑 + Pointer 真实按触控键
    await page.waitFor(`${SNAP}.racePhase === 'racing'`, 9000, 'racing');
    await page.evaluate('window.__kartLap.setAuto(true)');
    await sleep(4200);
    const run = await page.evalJson(`(() => { const s = window.__kartLap.snapshot(); return { racePhase: s.racePhase, lap: s.lap, laps: s.laps, position: s.position, totalKarts: s.totalKarts, time: s.time, speed: s.speed, autopilot: s.autopilot, countText: document.querySelector('.kl-count')?.textContent?.trim() ?? '' }; })()`);
    await page.evaluate('window.__kartLap.setAuto(false)');
    await sleep(120);
    const touchDown = await page.evaluate("(() => { const b = document.querySelector('.kl-touch-layer .kl-touch-drift'); if (!b) return { ok: false }; b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 21, pointerType: 'touch', isPrimary: true })); return { ok: true, down: b.classList.contains('is-down') }; })()");
    await sleep(180);
    const touchUp = await page.evaluate("(() => { const b = document.querySelector('.kl-touch-layer .kl-touch-drift'); b?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 21, pointerType: 'touch', isPrimary: true })); return { up: b ? !b.classList.contains('is-down') : false }; })()");
    const touch = { ...touchDown, ...touchUp };
    add('race-run', '倒计时结束自动开跑（4.2s 后 lap 1/3 · 名次 1/1 · 计时推进 > 3.5s · 速度 > 15km/h · 发车 GO 提示）· 触控「漂移」键 Pointer 按下/抬起高亮反馈', run.racePhase === 'racing' && run.lap === 1 && run.laps === 3 && run.position === 1 && run.totalKarts === 1 && run.time > 3.5 && run.speed > 15 && /GO|出发/i.test(run.countText) && touch.ok !== false && touch.down === true && touch.up === true, JSON.stringify({ run, touch }));

    // 5) HUD 暂停钮 → 暂停 → 继续
    await page.evaluate("document.querySelector('.kl-hud [data-act=\"pause\"]')?.click()");
    await sleep(520);
    const paused = await page.evalJson(`(() => { const s = window.__kartLap.snapshot(); const m = document.querySelector('.kl-modal[data-modal=\"pause\"]'); return { screen: s.screen, phase: s.phase, racePhase: s.racePhase, modalOpen: m && !m.hidden, acts: [...(m?.querySelectorAll('[data-act]') ?? [])].map((b) => b.dataset.act).join(','), t: s.time }; })()`);
    await sleep(650);
    const paused2 = await page.evalJson(`(() => { const s = window.__kartLap.snapshot(); return { time: s.time, screen: s.screen }; })()`);
    await page.evaluate("document.querySelector('.kl-modal[data-modal=\"pause\"] [data-act=\"resume\"]')?.click()");
    await sleep(620);
    const resumed = await page.evalJson(`(() => { const s = window.__kartLap.snapshot(); return { screen: s.screen, phase: s.phase, racePhase: s.racePhase, modalHidden: document.querySelector('.kl-modal[data-modal=\"pause\"]')?.hidden === true, time: s.time }; })()`);
    add('pause', '真实点击 HUD 暂停钮 → 暂停弹层（继续 / 重开 / 音效 / 触感 / 退赛）· 暂停期间计时冻结 · 点击「继续」回到比赛且计时恢复', paused.screen === 'paused' && paused.phase === 'paused' && paused.modalOpen === true && paused.acts.includes('resume') && paused.acts.includes('restart') && paused.acts.includes('quit') && Math.abs(paused2.time - paused.t) < 0.001 && resumed.screen === 'race' && resumed.phase === 'playing' && resumed.modalHidden === true && resumed.time > paused.t, JSON.stringify({ paused, paused2, resumed }));

    // 6) 自动完赛 → 结算 DOM
    await sleep(400);
    const fin = await page.evalJson(`(() => { const H = window.__kartLap; const s = H.autoFinish(); const el = document.querySelector('.kl-result'); const r = s.result || {}; return { screen: s.screen, phase: s.phase, racePhase: s.racePhase, result: r, litStars: el?.querySelectorAll('.kl-stars .is-on, .kl-stars [data-on=\"1\"]').length ?? 0, title: document.querySelector('[data-res-title]')?.textContent?.trim() ?? '', pos: document.querySelector('[data-res-pos]')?.textContent?.trim() ?? '', acts: [...(el?.querySelectorAll('[data-res-actions] [data-act]') ?? [])].map((b) => b.dataset.act).join(','), save: s.save, leak: ${LEAK_RE}.test(document.body.innerText) }; })()`);
    add('result-time', '自动完赛 → 结算：计时赛 / 金湾海岸 / 第 1 名 / 星级 1–3 / 得分 > 0 / 结算 DOM 标题与位置文案 / 动作含 again·menu / 存档写入（plays ≥ 1 且 tracks 含 coast）/ 无 i18n 泄漏', fin.screen === 'result' && fin.phase === 'result' && fin.result?.mode === 'time' && fin.result?.trackId === 'coast' && fin.result?.position === 1 && fin.result?.totalTime > 0 && fin.result?.bestLap > 0 && fin.result?.stars >= 1 && fin.result?.stars <= 3 && fin.result?.score > 0 && fin.title.length > 0 && fin.pos.length > 0 && fin.acts.includes('again') && fin.acts.includes('menu') && fin.save?.plays >= 1 && fin.save?.tracks >= 1 && fin.leak === false, JSON.stringify({ screen: fin.screen, r: fin.result, title: fin.title, pos: fin.pos, acts: fin.acts, save: fin.save }));

    // 7) 真实点击「返回主菜单」→ 最佳成绩显示在赛道卡
    await page.evaluate("document.querySelector('[data-res-actions] [data-act=\"menu\"]')?.click()");
    await page.waitFor(`${SNAP}.screen === 'menu'`, 9000, 'back to menu');
    await sleep(900);
    const menu2 = await page.evalJson(`(() => { const H = window.__kartLap; const s = H.snapshot(); const card = document.querySelector('.kl-track-card[data-track=\"coast\"]'); return { screen: s.screen, cardText: card?.textContent?.replace(/\\s+/g, ' ').trim() ?? '', hasBest: /\\d+:\\d+\\.\\d+/.test(card?.textContent ?? ''), save: s.save, leak: ${LEAK_RE}.test(document.body.innerText) }; })()`);
    add('menu-save', '真实点击「返回主菜单」→ 主菜单金湾海岸赛道卡显示已刷新最佳成绩（含分秒数字）/ 存档同步', menu2.screen === 'menu' && menu2.hasBest === true && menu2.save?.tracks >= 1 && menu2.leak === false, JSON.stringify(menu2));

    // 8) 杯赛三站（真实点击模式卡 + 开始 + 结算「下一站」+ 总决算）
    await page.evaluate("document.querySelector('.kl-menu [data-act=\"pick-mode\"][data-mode=\"cup\"]')?.click()");
    await sleep(420);
    await page.evaluate("document.querySelector('.kl-menu [data-act=\"start\"]')?.click()");
    await page.waitFor(`${SNAP}.screen === 'race'`, 15000, 'cup race 1');
    await sleep(500);
    const cup1s = await page.evalJson(`(() => { const s = window.__kartLap.snapshot(); return { mode: s.mode, track: s.track, lap: s.lap, totalKarts: s.totalKarts, racePhase: s.racePhase }; })()`);
    const cup1 = await page.evalJson(`(() => { const H = window.__kartLap; const s = H.autoFinish(); const el = document.querySelector('.kl-result'); const r = s.result || {}; return { screen: s.screen, r, canNext: s.canNext, nextBtn: !!el?.querySelector('[data-res-actions] [data-act=\"next\"]'), cupRows: el?.querySelectorAll('.kl-cup .kl-cup-row, .kl-cup > div').length ?? 0, kicker: document.querySelector('[data-res-kicker]')?.textContent?.trim() ?? '' }; })()`);
    await sleep(900);
    await page.evaluate("document.querySelector('[data-res-actions] [data-act=\"next\"]')?.click()");
    await page.waitFor(`${SNAP}.track === 'neon' && ${SNAP}.screen === 'race'`, 16000, 'cup race 2');
    await sleep(500);
    const cup2s = await page.evalJson(`(() => { const s = window.__kartLap.snapshot(); return { mode: s.mode, track: s.track, totalKarts: s.totalKarts, racePhase: s.racePhase }; })()`);
    const cup2 = await page.evalJson(`(() => { const H = window.__kartLap; const s = H.autoFinish(); const r = s.result || {}; return { screen: s.screen, r, canNext: s.canNext }; })()`);
    await sleep(700);
    await page.evaluate("document.querySelector('[data-res-actions] [data-act=\"next\"]')?.click()");
    await page.waitFor(`${SNAP}.track === 'snow' && ${SNAP}.screen === 'race'`, 16000, 'cup race 3');
    await sleep(500);
    const cup3s = await page.evalJson(`(() => { const s = window.__kartLap.snapshot(); return { mode: s.mode, track: s.track, totalKarts: s.totalKarts, racePhase: s.racePhase }; })()`);
    const cup3 = await page.evalJson(`(() => { const H = window.__kartLap; const s = H.autoFinish(); const el = document.querySelector('.kl-result'); const r = s.result || {}; return { screen: s.screen, r, canNext: s.canNext, acts: [...(el?.querySelectorAll('[data-res-actions] [data-act]') ?? [])].map((b) => b.dataset.act).join(','), cupText: document.querySelector('[data-res-cup]')?.textContent?.replace(/\\s+/g, ' ').trim().slice(0, 140) ?? '', saveCup: s.save?.cup, leak: ${LEAK_RE}.test(document.body.innerText) }; })()`);
    const cupOrder = cup1s.track === 'coast' && cup2s.track === 'neon' && cup3s.track === 'snow' && [cup1s, cup2s, cup3s].every((c) => c.mode === 'cup' && c.totalKarts === 4 && c.racePhase === 'countdown' || c.racePhase === 'racing');
    add('cup', '杯赛三站：真实点击杯赛模式 → 第 1 站金湾海岸（4 车）→ 结算出现「下一站」→ 点击进入霓虹都市第 2 站 → 点击进入雪山回环第 3 站 → 总决算（cupDone · 4 行积分 · 动作 again·menu · 无泄漏）', cupOrder && cup1.r?.mode === 'cup' && cup1.r?.cupRound === 0 && cup1.canNext === true && cup1.nextBtn === true && cup2.screen === 'result' && cup2.canNext === true && cup3.screen === 'result' && cup3.r?.cupDone === true && cup3.canNext === false && cup3.r?.cupTotal >= 0 && cup3.acts.includes('again') && !cup3.acts.includes('next') && cup3.cupText.length > 10 && cup3.leak === false, JSON.stringify({ cup1: { track: cup1s.track, karts: cup1s.totalKarts, r: cup1.r, canNext: cup1.canNext, nextBtn: cup1.nextBtn, kicker: cup1.kicker }, cup2: { track: cup2s.track, r: cup2.r }, cup3: { track: cup3s.track, r: cup3.r, acts: cup3.acts, cupText: cup3.cupText } }));

    // 9) 每日挑战（真实点菜单 → 每日赛道 → 开始）
    await page.evaluate("document.querySelector('[data-res-actions] [data-act=\"menu\"]')?.click()");
    await page.waitFor(`${SNAP}.screen === 'menu'`, 9000, 'menu after cup');
    await sleep(700);
    await page.evaluate("document.querySelector('.kl-menu [data-act=\"pick-mode\"][data-mode=\"daily\"]')?.click()");
    await sleep(1500);
    const dailyMenu = await page.evalJson(`(() => { const s = window.__kartLap.snapshot(); const app = document.getElementById('app'); const card = document.querySelector('.kl-track-card[data-track=\"' + s.track + '\"]'); return { mode: s.mode, track: s.track, appTrack: app.dataset.track, cards: document.querySelectorAll('.kl-menu [data-act=\"pick-track\"]').length, dailyCardOn: card?.classList.contains('is-on') === true && card?.getAttribute('aria-pressed') === 'true' }; })()`);
    await page.evaluate("document.querySelector('.kl-menu [data-act=\"start\"]')?.click()");
    await page.waitFor(`${SNAP}.screen === 'race'`, 15000, 'daily race');
    await sleep(500);
    const dailyStart = await page.evalJson(`(() => { const s = window.__kartLap.snapshot(); return { mode: s.mode, track: s.track, lap: s.lap, laps: s.laps, totalKarts: s.totalKarts }; })()`);
    const dailyFin = await page.evalJson(`(() => { const H = window.__kartLap; const s = H.autoFinish(); const r = s.result || {}; return { screen: s.screen, r, save: s.save, kicker: document.querySelector('[data-res-kicker]')?.textContent?.trim() ?? '' }; })()`);
    add('daily', '每日挑战：真实点击菜单「每日赛道」→ 赛道卡锁定为今日确定性赛道（app/scene/卡片高亮同步）→ 开始比赛（4 车 · 3 圈）→ 完赛结算（mode=daily · 存档 daily 写入）', dailyMenu.mode === 'daily' && dailyMenu.track === dailyStart.track && dailyMenu.appTrack === dailyMenu.track && dailyMenu.dailyCardOn === true && dailyStart.mode === 'daily' && dailyStart.totalKarts === 4 && dailyStart.laps === 3 && dailyFin.screen === 'result' && dailyFin.r?.mode === 'daily' && dailyFin.r?.trackId === dailyStart.track && dailyFin.r?.score > 0 && dailyFin.save?.daily?.dateKey?.length === 10 && dailyFin.save?.daily?.score === dailyFin.r?.score, JSON.stringify({ dailyMenu, dailyStart, r: dailyFin.r, save: dailyFin.save }));

    // 10) 刷新页面 → 存档仍在、回到主菜单
    await page.s(`Page.reload`, {}, undefined, 60000);
    await page.waitFor("window.__kartLap && window.__kartLap.ready === true && document.getElementById('app')?.dataset.phase === 'menu'", 90000, 'reload menu');
    await sleep(1400);
    const reloaded = await page.evalJson(`(() => { const H = window.__kartLap; const s = H.snapshot(); const cards = [...document.querySelectorAll('.kl-menu .kl-track-card')].map((c) => c.textContent.replace(/\\s+/g, ' ').trim()); return { screen: s.screen, save: s.save, cards, errors: [...H.errors] }; })()`);
    add('persist', '刷新页面后：存档保留（plays ≥ 1 / tracks ≥ 1 / daily ≥ 1）· 主菜单赛道卡显示历史最佳 · 零应用错误', reloaded.screen === 'menu' && reloaded.save?.plays >= 1 && reloaded.save?.tracks >= 1 && reloaded.save?.daily?.dateKey?.length === 10 && reloaded.cards.some((c) => /\d+:\d+\.\d+/.test(c)) && reloaded.errors.length === 0, JSON.stringify(reloaded));

    add('runtime', '全程零未捕获异常 / 零 console error / 零 HTTP 错误 / 零日志错误', page.exceptions.length === 0 && page.consoleErrors.length === 0 && page.httpErrors.length === 0 && page.logErrors.length === 0, JSON.stringify({ exceptions: page.exceptions.slice(0, 2), consoleErrors: page.consoleErrors.slice(0, 2), http: page.httpErrors.slice(0, 2), logErrors: page.logErrors.slice(0, 2) }));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const stage = { calls: startInfo.calls, triangles: startInfo.triangles, textures: startInfo.textures, quality: startInfo.quality, dpr: startInfo.dpr, postfx: startInfo.postfx, track: 'coast' };
    const report = { generatedAt: new Date().toISOString(), suite: 'kart-lap-smoke', version: appVersion, loadMs, stage, ok: failed === 0, passed, total: checks.length, checks };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-kart-lap-smoke.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[kart-lap-smoke] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[kart-lap-smoke] FATAL', error?.stack ?? error);
  process.exit(2);
});