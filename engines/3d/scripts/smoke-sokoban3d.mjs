#!/usr/bin/env node
// 0.12.0 旗舰 07 sokoban3d（立体推箱 / Box Push 3D）无头 Edge 可玩验收（npm run smoke:sokoban3d）
// 流程：Vite 构建 apps/sokoban3d → 静态服务 → 无头 Edge（390×844@2 移动仿真）→ 零依赖 CDP：
//   1) 启动就绪 / 主菜单（三模式卡 + 3 章 24 关 + 关卡锁）/ 自动演示 / 设置与玩法面板
//   2) 炉火木屋第 1 关：真实按钮开局 → 倒计时 → 跳过倒计时 → 按提示走一步 → 撤销 → 自动托管通关 → 结算 → 纪录写入
//   3) 下一关按钮 / 暂停 / 继续 / 重开 / 返回主菜单
//   4) 每日一关（真实求解通关 / 连续打卡写入）与限步挑战（真实预算 / 通关 / 强制失败结算）
//   5) 三章主题切换 / 画质三档 / draw calls 预算 / 取景 vfit=ok / 零报错
// 产出：docs/probes/<date>-sokoban3d-smoke.json + 截图；全部通过退出码 0。
// 用法：node scripts/smoke-sokoban3d.mjs [--no-build] [--timeout-ms=300000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 300000;
const appDir = join(root, 'apps', 'sokoban3d');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[sokoban3d-smoke] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[sokoban3d-smoke] vite build apps/sokoban3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/sokoban3d/dist，请先构建');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-sokoban-smoke-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[sokoban3d-smoke] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?probe=1&capture=1&governor=0`);
    const tNav = Date.now();
    await page.waitFor("window.__sokoban && window.__sokoban.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    const loadMs = Date.now() - tNav;
    await sleep(1400);

    const shots = [];
    const shot = async (name) => {
      const file = join(probesDir, `${stamp}-sokoban3d-smoke-${name}.png`);
      await page.screenshot(file);
      shots.push(file.slice(root.length + 1).replaceAll('\\', '/'));
    };

    // 1) 启动 / 主菜单
    const boot = await page.evalJson(`(() => {
      const app = document.getElementById('app');
      const H = window.__sokoban;
      const info = H.renderInfo();
      const menu = document.getElementById('menu');
      return {
        version: H.version, phase: app.dataset.phase, manifestOk: app.dataset.manifestOk, quality: app.dataset.quality,
        vfit: app.dataset.vfit, errors: [...H.errors], bootGone: !document.getElementById('boot'),
        title: document.getElementById('menu-title')?.textContent ?? '',
        tagline: document.getElementById('menu-tagline')?.textContent ?? '',
        modes: document.querySelectorAll('.sb-modes .hop-mode-card').length, levels: document.querySelectorAll('.sb-lvl').length,
        locked: document.querySelectorAll('.sb-lvl.is-locked').length,
        menuVisible: !!menu && menu.hidden === false && getComputedStyle(menu).display !== 'none',
        leak: /\\b(menu|hud|pause|result|settings|howto|boot|toast|popup|dock|mode|live|pop|toast)\\.[a-zA-Z]+/.test(document.body.innerText),
        scene: info.scene, frame: info.frame, stats: info.stats, attract: H.attract(), audio: H.audioState(),
      };
    })()`);
    add('boot', `启动就绪：ready / phase=menu / 版本 ${appVersion} / errors 为空`, boot.phase === 'menu' && boot.version === appVersion && boot.errors.length === 0, `version=${boot.version} loadMs=${loadMs} manifestOk=${boot.manifestOk} quality=${boot.quality}`);
    add('boot', '启动屏移除 / 主菜单演示房间：炉火木屋 3D 场景在跑（木箱 ≥ 2、draw calls > 10、三角面 > 8000）', boot.bootGone && boot.scene.menu === true && boot.scene.theme === 0 && boot.scene.boxes >= 2 && boot.stats.calls > 10 && boot.stats.triangles > 8000, `boxes=${boot.scene.boxes} theme=${boot.scene.theme} calls=${boot.stats.calls} tris=${boot.stats.triangles} w=${boot.scene.width} h=${boot.scene.height}`);
    add('menu', '主菜单 UI：标题 + 标语 + 3 张模式卡 + 3 章 24 关按钮 + 未解锁关卡带锁 + 无 i18n 键泄漏', boot.menuVisible && boot.title.length >= 2 && boot.tagline.length >= 4 && boot.modes === 3 && boot.levels === 24 && boot.locked === 23 && !boot.leak, `title="${boot.title}" modes=${boot.modes} levels=${boot.levels} locked=${boot.locked} leak=${boot.leak}`);
    add('menu', '窄屏取景：vfit=ok + 竖屏 FOV 30 + 自动演示内核在跑', boot.vfit === 'ok' && boot.frame?.ok === true && boot.scene.narrow === true && boot.scene.fov <= 30.5 && !!boot.attract && boot.attract.phase === 'playing', `vfit=${boot.vfit} safe=${JSON.stringify(boot.frame?.safe)} fov=${boot.scene.fov} attract=${JSON.stringify(boot.attract)}`);
    await shot('menu');

    // 设置面板
    await page.evaluate("document.querySelector('.hop-menu-foot [data-kind=settings]').click()");
    await sleep(320);
    const sheet = await page.evalJson(`(() => { const s = document.getElementById('sheet'); const c = s.querySelector('.hop-sheet-card'); return { open: s.hidden === false && s.dataset.kind === 'settings', h: Math.round(c.getBoundingClientRect().height), segs: s.querySelectorAll('[data-action="set-quality"]').length, sliders: s.querySelectorAll('input[type=range]').length }; })()`);
    add('sheet', '设置面板：从主菜单按钮打开、有 4 档画质与 2 条音量滑杆、高度合理', sheet.open && sheet.h >= 240 && sheet.segs === 4 && sheet.sliders === 2, JSON.stringify(sheet));
    await shot('settings');
    await page.evaluate("document.querySelector('#sheet [data-action=close-sheet]').click()");
    await sleep(240);
    // 玩法面板
    await page.evaluate("document.querySelector('.hop-menu-foot [data-kind=howto]').click()");
    await sleep(260);
    const howto = await page.evalJson(`(() => ({ open: document.getElementById('sheet').dataset.kind === 'howto', items: document.querySelectorAll('.hop-howto li').length }))()`);
    add('sheet', '玩法面板：8 条说明可读', howto.open && howto.items === 8, JSON.stringify(howto));
    await page.evaluate("document.querySelector('#sheet [data-action=close-sheet]').click()");
    await sleep(220);

    // 2) 第 1 关：真实按钮开局 → 倒计时 → 跳过 → 提示一步 → 撤销 → 自动托管通关
    await page.evaluate("document.querySelector('.sb-mode-level').click()");
    await sleep(380);
    const cd = await page.evalJson(`(() => ({ phase: document.getElementById('app').dataset.phase, countdown: document.getElementById('countdown').hidden === false, num: document.getElementById('countdown-num').textContent }))()`);
    add('level', '真实点击「关卡模式」：进入倒计时（phase=countdown + 倒计时数字可见）', cd.phase === 'countdown' && cd.countdown && /^[1-4]$/.test(cd.num), JSON.stringify(cd));
    await page.evaluate('window.__sokoban.skipCountdown();');
    await page.waitFor("document.getElementById('app').dataset.phase === 'playing'", 5000, 'playing');
    await sleep(700);
    const step = await page.evalJson(`(() => { const H = window.__sokoban; const h = H.hint(); const before = H.getState(); const ok = h ? H.step(h.dir) : false; const after = H.getState(); const undone = H.undo(); const back = H.getState(); const again = H.step(h.dir); const fin = H.getState(); return { hint: h, ok, moves1: after.moves, undone, movesBack: back.moves, again, moves2: fin.moves, player: before.player, player2: fin.player, calls: H.stageStats().calls, vfit: document.getElementById('app').dataset.vfit, proj: H.projectCell(Math.floor(before.player / before.width), before.player % before.width), popups: H.popupCount() }; })()`);
    add('level', '第 1 关进行中：按提示走一步（moves=1）→ 撤销（moves=0）→ 再走一步（moves=1）/ 主角位置前进 / 出生格投影在视口内', step.hint && step.ok && step.moves1 === 1 && step.undone === true && step.movesBack === 0 && step.again === true && step.moves2 === 1 && step.player2 !== step.player && step.proj.visible && step.proj.x > 40 && step.proj.x < 350 && step.vfit === 'ok', JSON.stringify({ hint: step.hint && { dir: step.hint.dir, steps: step.hint.steps, method: step.hint.method }, ok: step.ok, moves1: step.moves1, undone: step.undone, movesBack: step.movesBack, moves2: step.moves2, proj: step.proj }));
    await sleep(700);
    await shot('play-level1');

    // 自动托管直到通关
    await page.evaluate('window.__sokoban.autoInput(true)');
    await page.waitFor("document.getElementById('app').dataset.phase === 'result'", 60000, 'level 1 clear');
    await sleep(480);
    const res1 = await page.evalJson(`(() => { const H = window.__sokoban; const r = H.lastResult(); return { r, result: document.getElementById('app').dataset.result, lastScore: document.getElementById('app').dataset.lastScore, sheetKind: document.getElementById('sheet').dataset.kind, sheetOpen: document.getElementById('sheet').hidden === false, bests: H.bests().levels[0], unlockedNext: H.unlocked(1), title: document.querySelector('.hop-result-head h3')?.textContent ?? '', stars: document.querySelector('.hop-rating')?.textContent ?? '' }; })()`);
    add('level', '第 1 关自动托管通关：result=clear、结算面板打开、三星入账、第 2 关解锁', res1.result === 'clear' && res1.r?.cleared === true && res1.r.score >= 800 && res1.r.rating === 3 && res1.sheetOpen && res1.sheetKind === 'result' && res1.bests.stars === 3 && res1.unlockedNext === true, `score=${res1.r?.score} rating=${res1.r?.rating} moves=${res1.r?.moves} par=${res1.r?.par} pushes=${res1.r?.pushes} bests=${JSON.stringify(res1.bests)} title="${res1.title}" stars="${res1.stars}"`);
    await shot('result-level1');

    // 3) 下一关 → 暂停 → 继续 → 重开 → 返回主菜单
    await page.evaluate("document.querySelector('#sheet [data-action=next]')?.click()");
    await sleep(320);
    const nextPhase = await page.evaluate("document.getElementById('app').dataset.phase");
    const nextLevel = await page.evaluate('window.__sokoban.level()');
    await page.evaluate('window.__sokoban.skipCountdown();');
    await sleep(600);
    const hud = await page.evalJson(`(() => ({ title: document.getElementById('hud-level')?.textContent ?? '', moves: document.getElementById('hud-moves-v')?.textContent, par: document.getElementById('hud-par-v')?.textContent, goal: document.getElementById('hud-goal-v')?.textContent, dpadVisible: document.getElementById('dpad').hidden === false, dockVisible: document.getElementById('controls').hidden === false, dockBtns: document.querySelectorAll('#controls .sb-dock-btn').length }))()`);
    await page.evaluate("document.querySelector('#hud [data-action=pause]').click()");
    await sleep(360);
    const paused = await page.evalJson(`(() => ({ phase: document.getElementById('app').dataset.phase, sheet: document.getElementById('sheet').dataset.kind, open: document.getElementById('sheet').hidden === false }))()`);
    add('flow', '「下一关」进入第 2 关倒计时；HUD 标题 / 步数 / 标准步数 / 归位进度可见；D-pad 与四键 Dock 可见；HUD 暂停键打开暂停面板', nextPhase === 'countdown' && nextLevel === 1 && paused.phase === 'paused' && paused.sheet === 'pause' && paused.open && hud.dpadVisible && hud.dockVisible && hud.dockBtns === 4 && hud.par === '6' && hud.goal === '0 / 1', `next=${nextPhase} level=${nextLevel} hud=${JSON.stringify(hud)} paused=${JSON.stringify(paused)}`);
    await shot('pause');
    await page.evaluate("document.querySelector('#sheet [data-action=resume]').click()");
    await sleep(320);
    const p2 = await page.evaluate("document.getElementById('app').dataset.phase");
    await page.evaluate("document.querySelector('#hud [data-action=pause]').click()");
    await sleep(240);
    await page.evaluate("document.querySelector('#sheet [data-action=restart]').click()");
    await sleep(280);
    const p3 = await page.evaluate("document.getElementById('app').dataset.phase");
    await page.evaluate("window.__sokoban.toMenu()");
    await sleep(380);
    const p4 = await page.evaluate("document.getElementById('app').dataset.phase");
    add('flow', '继续 → 再暂停 → 重开（回到倒计时）→ 返回主菜单', p2 === 'playing' && p3 === 'countdown' && p4 === 'menu', `resume=${p2} restart=${p3} menu=${p4}`);

    // 4a) 每日一关
    const daily = await page.evalJson(`(() => {
      const H = window.__sokoban;
      H.start('daily', { skipCountdown: true });
      const st = H.getState();
      return { mode: st.mode, dayKey: st.dayKey, budget: st.budget, boxes: st.boxes.length, par: st.par, optimal: st.optimal.length, title: document.getElementById('hud-level')?.textContent ?? '', phase: document.getElementById('app').dataset.phase };
    })()`);
    add('daily', '每日一关：今日日期键生成棋盘（mode=daily / 不限步 / 带最优解 / HUD 显示日期）', daily.mode === 'daily' && /^\d{4}-\d{2}-\d{2}$/.test(daily.dayKey) && daily.budget === 0 && daily.boxes >= 1 && daily.optimal >= daily.par && daily.phase === 'playing' && daily.title.includes(daily.dayKey), JSON.stringify(daily));
    await sleep(500);
    await shot('play-daily');
    await page.evaluate('window.__sokoban.autoInput(true)');
    await page.waitFor("document.getElementById('app').dataset.phase === 'result'", 90000, 'daily clear');
    await sleep(450);
    const dailyRes = await page.evalJson(`(() => { const H = window.__sokoban; const r = H.lastResult(); return { r, result: document.getElementById('app').dataset.result, daily: H.bests().daily, newBest: !!document.querySelector('.hop-newbest'), streakText: document.querySelector('.sb-streak')?.textContent ?? '' }; })()`);
    add('daily', '每日一关自动求解通关：result=clear、连续打卡写入（streak=1 / done=1 / lastDay=今天）、结算显示连续天数', dailyRes.result === 'clear' && dailyRes.r?.cleared === true && dailyRes.r.mode === 'daily' && dailyRes.daily.streak === 1 && dailyRes.daily.done === 1 && dailyRes.daily.lastDay === daily.dayKey && dailyRes.r.streak === 1 && dailyRes.streakText.length > 0, `score=${dailyRes.r?.score} moves=${dailyRes.r?.moves} par=${dailyRes.r?.par} daily=${JSON.stringify(dailyRes.daily)} streak="${dailyRes.streakText}"`);
    await shot('result-daily');

    // 4b) 限步挑战：预算 / 通关
    await page.evaluate("window.__sokoban.toMenu()");
    await sleep(240);
    const moves = await page.evalJson(`(() => {
      const H = window.__sokoban;
      H.start('moves', { level: 0, skipCountdown: true });
      const st = H.getState();
      return { mode: st.mode, budget: st.budget, par: st.par, movesLabel: document.getElementById('hud-moves-l')?.textContent ?? '', movesShown: document.getElementById('hud-moves-v')?.textContent ?? '', parPill: document.getElementById('hud-par-pill')?.textContent ?? '' };
    })()`);
    const expectBudget = Math.max(moves.par + 3, moves.par + Math.ceil(moves.par * 0.25));
    add('moves', '限步挑战：预算 = par + max(3, ceil(par×0.25))；HUD 显示「剩余」步数与标准步数', moves.mode === 'moves' && moves.budget === expectBudget && moves.movesShown === String(expectBudget) && moves.movesLabel.length >= 1 && moves.parPill === `标准${moves.par}`, JSON.stringify(moves));
    await sleep(450);
    await shot('play-moves');
    await page.evaluate('window.__sokoban.autoInput(true)');
    await page.waitFor("document.getElementById('app').dataset.phase === 'result'", 60000, 'moves clear');
    await sleep(450);
    const movesRes = await page.evalJson(`(() => { const H = window.__sokoban; const r = H.lastResult(); return { r, result: document.getElementById('app').dataset.result, moves: H.bests().moves }; })()`);
    add('moves', '限步挑战通关：result=clear、在预算内完成、纪录写入 completed=1', movesRes.result === 'clear' && movesRes.r?.cleared === true && movesRes.r.mode === 'moves' && movesRes.r.moves <= movesRes.r.budget && movesRes.r.rating >= 2 && movesRes.moves.completed === 1 && movesRes.moves.bestScore === movesRes.r.score, `score=${movesRes.r?.score} rating=${movesRes.r?.rating} moves=${movesRes.r?.moves}/${movesRes.r?.budget} rec=${JSON.stringify(movesRes.moves)}`);
    await shot('result-moves');

    // 4c) 限步挑战：强制失败结算
    await page.evaluate("window.__sokoban.toMenu()");
    await sleep(220);
    await page.evaluate("window.__sokoban.start('moves', { level: 0, skipCountdown: true }); window.__sokoban.forceFinish('moves');");
    await sleep(420);
    const failRes = await page.evalJson(`(() => { const H = window.__sokoban; const r = H.lastResult(); return { r, result: document.getElementById('app').dataset.result, phase: document.getElementById('app').dataset.phase, cleared: r?.cleared, rating: r?.rating, head: document.querySelector('.hop-result-head')?.className ?? '' }; })()`);
    add('moves', '限步挑战失败结算：phase=result / result=moves / cleared=false / 不计星', failRes.phase === 'result' && failRes.result === 'moves' && failRes.cleared === false && failRes.rating === 0 && failRes.head.includes('hop-result-fail'), JSON.stringify({ result: failRes.result, cleared: failRes.cleared, rating: failRes.rating, head: failRes.head }));

    // 5) 三章主题随关卡切换
    const themes = await page.evalJson(`(() => {
      const H = window.__sokoban; const out = {};
      out.menu = H.sceneGeo().theme;
      H.start('level', { level: 0, skipCountdown: true }); out.cabin = H.sceneGeo().theme;
      H.start('level', { level: 8, skipCountdown: true }); out.garden = H.sceneGeo().theme;
      H.start('level', { level: 16, skipCountdown: true }); out.igloo = H.sceneGeo().theme;
      H.start('level', { level: 23, skipCountdown: true }); out.last = { level: H.level(), theme: H.sceneGeo().theme, chapter: document.getElementById('app').dataset.chapter };
      H.toMenu();
      return out;
    })()`);
    add('themes', '三章主题场景：1-8 炉火木屋 0 / 9-16 苔石庭院 1 / 17-24 极光冰屋 2，第 24 关仍为极光冰屋章', themes.cabin === 0 && themes.garden === 1 && themes.igloo === 2 && themes.last.level === 23 && themes.last.theme === 2, JSON.stringify(themes));

    // 6) 画质三档 / 预算
    const quality = await page.evalJson(`(async () => {
      const H = window.__sokoban; const out = {};
      for (const q of ['ultra', 'high', 'smooth']) { H.setQuality(q); await new Promise((r) => setTimeout(r, 750)); const i = H.renderInfo(); out[q] = { key: i.quality, calls: i.stats.calls, tris: i.stats.triangles, geos: i.stats.geometries, texs: i.stats.textures, postfx: i.stats.postfx, vfit: document.getElementById('app').dataset.vfit, q: document.getElementById('app').dataset.quality }; }
      H.setQuality('ultra'); await new Promise((r) => setTimeout(r, 550));
      return out;
    })()`, { awaitPromise: true });
    add('quality', '三档画质切换：ultra / high / smooth 依次生效，ultra 开后处理、smooth 关后处理，菜单 draw calls 在预算内（≤160）', quality.ultra.key === 'ultra' && quality.high.key === 'high' && quality.smooth.key === 'smooth' && quality.ultra.postfx === true && quality.smooth.postfx === false && quality.ultra.calls <= 160 && quality.ultra.vfit === 'ok', `ultra=${quality.ultra.calls}/${quality.ultra.tris} high=${quality.high.calls} smooth=${quality.smooth.calls} postfx=${quality.ultra.postfx}/${quality.smooth.postfx}`);

    // 7) 零报错
    const runtimeErrors = await page.evaluate("JSON.stringify({ errors: window.__sokoban.errors, exc: 0 })");
    const re = JSON.parse(runtimeErrors).errors;
    const pageErrors = [...page.exceptions, ...page.consoleErrors, ...page.logErrors, ...page.loadingFailed, ...page.httpErrors];
    add('errors', '零运行时报错 / 零控制台错误 / 零网络失败', re.length === 0 && pageErrors.length === 0, `H.errors=${re.length} pageErrors=${pageErrors.length}${pageErrors.length ? ' :: ' + pageErrors.slice(0, 3).join(' | ') : ''}`);

    const ok = checks.every((c) => c.ok);
    const report = { app: 'sokoban3d', version: appVersion, date: stamp, loadMs, ok, passed: checks.filter((c) => c.ok).length, total: checks.length, checks, shots, quality, stage: { calls: quality.ultra.calls, triangles: quality.ultra.tris, postfx: quality.ultra.postfx, preset: 'ultra', textures: quality.ultra.texs, geometries: quality.ultra.geos } };
    mkdirSync(probesDir, { recursive: true });
    writeFileSync(join(probesDir, `${stamp}-sokoban3d-smoke.json`), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[sokoban3d-smoke] ${ok ? 'PASS' : 'FAIL'} ${report.passed}/${report.total} → docs/probes/${stamp}-sokoban3d-smoke.json (loadMs=${loadMs})`);
    if (!ok) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile).catch(() => {});
  }
}

main().catch((err) => {
  console.error('[sokoban3d-smoke] fatal:', err?.stack ?? err);
  process.exit(1);
});