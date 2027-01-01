#!/usr/bin/env node
// 0.11.0 旗舰 06 match3-3d（宝石三消 / Gem Match 3D）无头 Edge 可玩验收（npm run smoke:match3-3d）
// 流程：Vite 构建 apps/match3-3d → 静态服务 → 无头 Edge（390×844@2 移动仿真）→ 零依赖 CDP：
//   1) 启动就绪 / 主菜单（三模式卡 + 3 章 24 关）/ 自动演示 / 设置与玩法面板
//   2) 糖果庭院 1-1：真实按钮开局 → 倒计时 → 跳过倒计时 → 提示交换一步 → 自动托管通关（真实内核 + 3D 场景）→ 结算 → 纪录写入
//   3) 下一关按钮 / 暂停 / 继续 / 重开 / 返回主菜单
//   4) 限时挑战（90s）与无尽升阶（25 步 / 达标加步升阶 / 强制结算）
//   5) 画质三档 / draw calls 预算 / 取景 vfit=ok / 零报错
// 产出：docs/probes/<date>-match3-3d-smoke.json + 截图；全部通过退出码 0。
// 用法：node scripts/smoke-match3-3d.mjs [--no-build] [--timeout-ms=240000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 240000;
const appDir = join(root, 'apps', 'match3-3d');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[match3-3d-smoke] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[match3-3d-smoke] vite build apps/match3-3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/match3-3d/dist，请先构建');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-match3-smoke-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[match3-3d-smoke] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?probe=1&capture=1&governor=0`);
    const tNav = Date.now();
    await page.waitFor("window.__match3 && window.__match3.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    const loadMs = Date.now() - tNav;
    await sleep(1200);

    const shots = [];
    const shot = async (name) => {
      const file = join(probesDir, `${stamp}-match3-3d-smoke-${name}.png`);
      await page.screenshot(file);
      shots.push(file.slice(root.length + 1).replaceAll('\\', '/'));
    };

    // 1) 启动 / 主菜单
    const boot = await page.evalJson(`(() => {
      const app = document.getElementById('app');
      const H = window.__match3;
      const info = H.renderInfo();
      const menu = document.getElementById('menu');
      return {
        version: H.version, phase: app.dataset.phase, manifestOk: app.dataset.manifestOk, quality: app.dataset.quality,
        vfit: app.dataset.vfit, errors: [...H.errors], bootGone: !document.getElementById('boot'),
        title: document.getElementById('menu-title')?.textContent ?? '',
        tagline: document.getElementById('menu-tagline')?.textContent ?? '',
        modes: document.querySelectorAll('.m3-modes .hop-mode-card').length, levels: document.querySelectorAll('.m3-lvl').length,
        menuVisible: !!menu && menu.hidden === false && getComputedStyle(menu).display !== 'none',
        leak: /\\b(menu|hud|pause|result|settings|howto|boot|toast|popup)\\.[a-zA-Z]+/.test(document.body.innerText),
        scene: info.scene, frame: info.frame, stats: info.stats, attract: H.attract(), audio: H.audioState(),
      };
    })()`);
    add('boot', `启动就绪：ready / phase=menu / 版本 ${appVersion} / errors 为空`, boot.phase === 'menu' && boot.version === appVersion && boot.errors.length === 0, `version=${boot.version} loadMs=${loadMs} manifestOk=${boot.manifestOk} quality=${boot.quality}`);
    add('boot', '启动屏移除 / 7×7 立体棋盘 49 颗宝石全部入场 / 甜品托盘与装饰环境可见（主题 0 糖果庭院）', boot.bootGone && boot.scene.gems === 49 && boot.scene.menu === true && boot.scene.theme === 0 && boot.stats.calls > 8 && boot.stats.triangles > 5000, `gems=${boot.scene.gems} theme=${boot.scene.theme} calls=${boot.stats.calls} tris=${boot.stats.triangles}`);
    add('menu', '主菜单 UI：标题 + 标语 + 3 张模式卡 + 3 章 24 关按钮 + 无 i18n 键泄漏', boot.menuVisible && boot.title.length >= 2 && boot.tagline.length >= 4 && boot.modes === 3 && boot.levels === 24 && !boot.leak, `title="${boot.title}" modes=${boot.modes} levels=${boot.levels} leak=${boot.leak}`);
    add('menu', '窄屏取景：vfit=ok + 竖屏 FOV 30 + 自动演示内核在跑', boot.vfit === 'ok' && boot.frame?.ok === true && boot.scene.narrow === true && boot.scene.fov <= 30.5 && !!boot.attract && boot.attract.phase === 'playing', `vfit=${boot.vfit} fov=${boot.scene.fov} attract=${JSON.stringify(boot.attract)}`);
    await shot('menu');

    // 设置面板
    await page.evaluate("document.querySelector('.hop-menu-foot [data-kind=settings]').click()");
    await sleep(300);
    const sheet = await page.evalJson(`(() => { const s = document.getElementById('sheet'); const c = s.querySelector('.hop-sheet-card'); return { open: s.hidden === false && s.dataset.kind === 'settings', h: Math.round(c.getBoundingClientRect().height), segs: s.querySelectorAll('[data-action="set-quality"]').length, sliders: s.querySelectorAll('input[type=range]').length }; })()`);
    add('sheet', '设置面板：从主菜单按钮打开、有 4 档画质与 2 条音量滑杆、高度合理', sheet.open && sheet.h >= 240 && sheet.segs === 4 && sheet.sliders === 2, JSON.stringify(sheet));
    await page.evaluate("document.querySelector('#sheet [data-action=close-sheet]').click()");
    await sleep(220);
    // 玩法面板
    await page.evaluate("document.querySelector('.hop-menu-foot [data-kind=howto]').click()");
    await sleep(250);
    const howto = await page.evalJson(`(() => ({ open: document.getElementById('sheet').dataset.kind === 'howto', items: document.querySelectorAll('.hop-howto li').length }))()`);
    add('sheet', '玩法面板：8 条说明可读', howto.open && howto.items === 8, JSON.stringify(howto));
    await page.evaluate("document.querySelector('#sheet [data-action=close-sheet]').click()");
    await sleep(200);

    // 2) 第 1 关：真实按钮开局 → 倒计时 → 跳过 → 提示交换一步 → 自动托管通关
    await page.evaluate("document.querySelector('.m3-mode-level').click()");
    await sleep(350);
    const cd = await page.evalJson(`(() => ({ phase: document.getElementById('app').dataset.phase, countdown: document.getElementById('countdown').hidden === false, num: document.getElementById('countdown-num').textContent }))()`);
    add('level', '真实点击「关卡模式」：进入倒计时（phase=countdown + 倒计时数字可见）', cd.phase === 'countdown' && cd.countdown && /^[1-4]$/.test(cd.num), JSON.stringify(cd));
    await page.evaluate('window.__match3.skipCountdown();');
    await page.waitFor("document.getElementById('app').dataset.phase === 'playing'", 5000, 'playing');
    await sleep(650);
    const move = await page.evalJson(`(() => { const H = window.__match3; const h = H.hint(); const r = h ? H.trySwap(h.a.row, h.a.col, h.b.row, h.b.col) : null; const st = H.getState(); return { hint: h, ok: r?.ok ?? false, score: st.score, movesLeft: st.movesLeft, calls: H.stageStats().calls, vfit: document.getElementById('app').dataset.vfit, proj: H.projectCell(3, 3), trash: st.board.filter((c) => c === null).length }; })()`);
    add('level', '第 1 关进行中：按提示交换两颗相邻宝石 → 三连消除得分 / 步数 -1 / 棋盘自动补满 / 棋盘中心投影在视口内', move.hint && move.ok && move.score > 0 && move.movesLeft === 19 && move.trash === 0 && move.proj.visible && move.proj.x > 80 && move.proj.x < 310 && move.vfit === 'ok', JSON.stringify(move));
    await sleep(900);
    await shot('play-level1');

    // 自动托管直到通关
    await page.evaluate('window.__match3.autoInput(true)');
    await page.waitFor("document.getElementById('app').dataset.phase === 'result'", 60000, 'level 1 clear');
    await sleep(450);
    const res1 = await page.evalJson(`(() => { const H = window.__match3; const r = H.lastResult(); return { r, result: document.getElementById('app').dataset.result, lastScore: document.getElementById('app').dataset.lastScore, sheetKind: document.getElementById('sheet').dataset.kind, sheetOpen: document.getElementById('sheet').hidden === false, bests: H.bests().levels[0], title: document.querySelector('.hop-result-head h3')?.textContent ?? '' }; })()`);
    add('level', '第 1 关自动托管通关：result=clear、结算面板打开、评价 / 星星 / 得分入账', res1.result === 'clear' && res1.r?.cleared === true && res1.r.score > 0 && res1.r.rating >= 1 && res1.sheetOpen && res1.sheetKind === 'result' && res1.bests.score === res1.r.score, `score=${res1.r?.score} rating=${res1.r?.rating} movesLeft=${res1.r?.movesLeft} chain=${res1.r?.maxChain} title="${res1.title}"`);
    await shot('result-level1');

    // 3) 下一关 → 暂停 → 继续 → 重开 → 返回主菜单
    await page.evaluate("document.querySelector('#sheet [data-action=next]')?.click()");
    await sleep(300);
    const nextPhase = await page.evaluate("document.getElementById('app').dataset.phase");
    const nextLevel = await page.evaluate('window.__match3.level()');
    await page.evaluate('window.__match3.skipCountdown();');
    await sleep(500);
    await page.evaluate("document.querySelector('#hud [data-action=pause]').click()");
    await sleep(350);
    const paused = await page.evalJson(`(() => ({ phase: document.getElementById('app').dataset.phase, sheet: document.getElementById('sheet').dataset.kind, open: document.getElementById('sheet').hidden === false }))()`);
    add('flow', '「下一关」进入第 2 关倒计时；HUD 暂停键打开暂停面板', nextPhase === 'countdown' && nextLevel === 1 && paused.phase === 'paused' && paused.sheet === 'pause' && paused.open, `next=${nextPhase} level=${nextLevel} paused=${JSON.stringify(paused)}`);
    await page.evaluate("document.querySelector('#sheet [data-action=resume]').click()");
    await sleep(300);
    const p2 = await page.evaluate("document.getElementById('app').dataset.phase");
    await page.evaluate("document.querySelector('#hud [data-action=pause]').click()");
    await sleep(220);
    await page.evaluate("document.querySelector('#sheet [data-action=restart]').click()");
    await sleep(260);
    const p3 = await page.evaluate("document.getElementById('app').dataset.phase");
    await page.evaluate("window.__match3.toMenu()");
    await sleep(350);
    const p4 = await page.evaluate("document.getElementById('app').dataset.phase");
    add('flow', '继续 → 再暂停 → 重开（回到倒计时）→ 返回主菜单', p2 === 'playing' && p3 === 'countdown' && p4 === 'menu', `resume=${p2} restart=${p3} menu=${p4}`);

    // 4) 限时挑战与无尽升阶
    const timed = await page.evalJson(`(() => {
      const H = window.__match3;
      H.start('timed', { skipCountdown: true, seed: 777 }); H.autoInput(true);
      const st = H.getState();
      return { mode: st.mode, limit: st.timeLimitMs, moves: st.movesLeft, movesTotal: st.movesTotal, timePill: document.getElementById('hud-time-pill').hidden === false, movesPill: document.getElementById('hud-moves-pill').hidden === true };
    })()`);
    add('timed', '限时挑战：90 秒倒计时、HUD 显示时间条并隐藏步数', timed.mode === 'timed' && timed.limit === 90000 && timed.timePill && timed.movesPill, JSON.stringify(timed));
    await sleep(2600);
    const timedMid = await page.evalJson(`(() => { const H = window.__match3; const st = H.getState(); return { score: st.score, timeLeft: st.timeLeftMs, phase: document.getElementById('app').dataset.phase }; })()`);
    add('timed', '限时挑战进行中：自动托管得分 & 倒计时推进', timedMid.phase === 'playing' && timedMid.score > 0 && timedMid.timeLeft < 90000, JSON.stringify(timedMid));
    await shot('play-timed');
    await page.evaluate("window.__match3.forceFinish('timeout')");
    await sleep(380);
    const timedEnd = await page.evalJson(`(() => { const r = window.__match3.lastResult(); return { result: document.getElementById('app').dataset.result, mode: r?.mode, score: r?.score, phase: document.getElementById('app').dataset.phase }; })()`);
    add('timed', '限时挑战强制结算：phase=result / mode=timed', timedEnd.phase === 'result' && timedEnd.mode === 'timed' && timedEnd.result === 'timeout', JSON.stringify(timedEnd));

    await page.evaluate("window.__match3.toMenu()");
    await sleep(250);
    await page.evaluate("window.__match3.start('endless', { skipCountdown: true, seed: 777 }); window.__match3.autoInput(true);");
    await page.waitFor("document.getElementById('app').dataset.phase === 'playing'", 5000, 'endless playing');
    await sleep(2800);
    const endless = await page.evalJson(`(() => { const st = window.__match3.getState(); return { mode: st.mode, movesLeft: st.movesLeft, movesTotal: st.movesTotal, stage: st.stage, score: st.score, target: st.endlessTarget, stagePill: document.getElementById('hud-stage-pill').hidden === false, movesPill: document.getElementById('hud-moves-pill').hidden === false }; })()`);
    add('endless', '无尽升阶：起始 25 步、自动托管得分、阶数随达标递增并加步、HUD 阶数与步数可见', endless.mode === 'endless' && endless.movesTotal >= 25 && endless.score > 0 && endless.stage >= 2 && endless.stagePill && endless.movesPill, JSON.stringify(endless));
    await shot('play-endless');
    await page.evaluate("window.__match3.forceFinish('moves')");
    await sleep(350);
    const endlessEnd = await page.evalJson(`(() => { const r = window.__match3.lastResult(); return { result: document.getElementById('app').dataset.result, mode: r?.mode, score: r?.score, stage: r?.stage, phase: document.getElementById('app').dataset.phase }; })()`);
    add('endless', '无尽升阶强制结算：phase=result / mode=endless / 阶数写入结算', endlessEnd.phase === 'result' && endlessEnd.mode === 'endless' && endlessEnd.stage >= 2, JSON.stringify(endlessEnd));

    // 5) 画质三档 / 预算
    const quality = await page.evalJson(`(async () => {
      const H = window.__match3; const out = {};
      H.toMenu();
      for (const q of ['ultra', 'high', 'smooth']) { H.setQuality(q); await new Promise((r) => setTimeout(r, 700)); const i = H.renderInfo(); out[q] = { key: i.quality, calls: i.stats.calls, tris: i.stats.triangles, geos: i.stats.geometries, texs: i.stats.textures, postfx: i.stats.postfx, vfit: document.getElementById('app').dataset.vfit, q: document.getElementById('app').dataset.quality }; }
      H.setQuality('ultra'); await new Promise((r) => setTimeout(r, 500));
      return out;
    })()`, { awaitPromise: true });
    add('quality', '三档画质切换：ultra / high / smooth 依次生效，ultra 开后处理、smooth 关后处理，菜单 draw calls 在预算内（≤140）', quality.ultra.key === 'ultra' && quality.high.key === 'high' && quality.smooth.key === 'smooth' && quality.ultra.postfx === true && quality.smooth.postfx === false && quality.ultra.calls <= 140 && quality.ultra.vfit === 'ok', `ultra=${quality.ultra.calls}/${quality.ultra.tris} high=${quality.high.calls} smooth=${quality.smooth.calls} postfx=${quality.ultra.postfx}/${quality.smooth.postfx}`);

    // 5b) 三章主题随关卡切换
    const themes = await page.evalJson(`(() => {
      const H = window.__match3; const out = {};
      out.menu = H.sceneGeo().theme;
      H.start('level', { level: 0, skipCountdown: true }); out.candy = H.sceneGeo().theme;
      H.start('level', { level: 8, skipCountdown: true }); out.ice = H.sceneGeo().theme;
      H.start('level', { level: 16, skipCountdown: true }); out.night = H.sceneGeo().theme;
      H.start('level', { level: 23, skipCountdown: true }); out.last = { level: H.level(), theme: H.sceneGeo().theme, chapter: document.getElementById('app').dataset.chapter };
      H.toMenu();
      return out;
    })()`);
    add('themes', '三章主题场景：1-8 糖果庭院 0 / 9-16 冰霜工坊 1 / 17-24 星夜甜品台 2，第 24 关仍为星夜章', themes.candy === 0 && themes.ice === 1 && themes.night === 2 && themes.last.level === 23 && themes.last.theme === 2, JSON.stringify(themes));

    // 6) 零报错
    const runtimeErrors = await page.evaluate("JSON.stringify({ errors: window.__match3.errors, exc: 0 })");
    const re = JSON.parse(runtimeErrors).errors;
    const pageErrors = [...page.exceptions, ...page.consoleErrors, ...page.logErrors, ...page.loadingFailed, ...page.httpErrors];
    add('errors', '零运行时报错 / 零控制台错误 / 零网络失败', re.length === 0 && pageErrors.length === 0, `H.errors=${re.length} pageErrors=${pageErrors.length}${pageErrors.length ? ' :: ' + pageErrors.slice(0, 3).join(' | ') : ''}`);

    const ok = checks.every((c) => c.ok);
    const report = { app: 'match3-3d', version: appVersion, date: stamp, loadMs, ok, passed: checks.filter((c) => c.ok).length, total: checks.length, checks, shots, quality, stage: { calls: quality.ultra.calls, triangles: quality.ultra.tris, postfx: quality.ultra.postfx, preset: 'ultra', textures: quality.ultra.texs, geometries: quality.ultra.geos } };
    mkdirSync(probesDir, { recursive: true });
    writeFileSync(join(probesDir, `${stamp}-match3-3d-smoke.json`), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[match3-3d-smoke] ${ok ? 'PASS' : 'FAIL'} ${report.passed}/${report.total} → docs/probes/${stamp}-match3-3d-smoke.json (loadMs=${loadMs})`);
    if (!ok) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile).catch(() => {});
  }
}

main().catch((err) => {
  console.error('[match3-3d-smoke] fatal:', err?.stack ?? err);
  process.exit(1);
});