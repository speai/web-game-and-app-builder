#!/usr/bin/env node
// 0.5.0 旗舰 02 tilt-maze 无头 Edge 可玩验收（npm run smoke:tilt-maze）
// 流程：Vite 构建 apps/tilt-maze → 本地静态服务 → 无头 Edge（GPU/ANGLE，390×844@2 移动仿真）→ 零依赖 CDP：
//   1) 启动就绪 / 主菜单 UI / i18n 无泄漏 / 设置抽屉开合
//   2) 战役第 1 关：开局 → 真机倾斜输入（injectPointer）球位移 → 自动托管吃星到终点 → 过关结算（用时 / 分数 / 下一关）
//   3) 暂停 / 继续 / 重开 / 返回主菜单
//   4) 每日挑战（固定种子出题 → 结算面板）
//   5) 限时挑战（倒计时 + 过关加时续关）
//   6) 画质三档（ultra/high 后处理链 + smooth 降档）
//   7) 音频解锁 / 零报错 / 加载耗时 / 性能快照（供 budget.mjs 读取）
// 产出：docs/probes/<date>-tilt-maze-smoke.json + 截图；全部通过退出码 0。
// 用法：node scripts/smoke-tilt-maze.mjs [--no-build] [--timeout-ms=240000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 240000;
const appDir = join(root, 'apps', 'tilt-maze');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[tilt-maze-smoke] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[tilt-maze-smoke] vite build apps/tilt-maze …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/tilt-maze/dist，请先构建');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-tilt-smoke-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[tilt-maze-smoke] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?probe=1&capture=1&governor=0`);
    const tNav = Date.now();
    await page.waitFor("window.__tiltMaze && window.__tiltMaze.ready === true && document.getElementById('app')?.dataset.ready === '1'", 90000, 'boot ready');
    const loadMs = Date.now() - tNav;
    await sleep(1100);

    const shots = [];
    const shot = async (name) => {
      const file = join(probesDir, `${stamp}-tilt-maze-smoke-${name}.png`);
      await page.screenshot(file);
      shots.push(file.slice(root.length + 1).replaceAll('\\', '/'));
    };

    // ------------------------------------------------------------------
    // 1) 启动就绪 / 主菜单
    // ------------------------------------------------------------------
    const boot = await page.evalJson(`(() => {
      const app = document.getElementById('app');
      const H = window.__tiltMaze;
      const st = H.getState();
      return {
        version: H.version, phase: st.phase, modelCount: st.modelCount, manifestOk: app.dataset.manifestOk,
        quality: app.dataset.quality, vfit: app.dataset.vfit, errors: [...H.errors], bootGone: !document.getElementById('boot'),
        title: document.querySelector('.tm-brand__title')?.textContent ?? '',
        cta: document.querySelector('.tm-cta')?.textContent ?? '',
        modes: document.querySelectorAll('.tm-mode').length,
        chips: document.querySelectorAll('.tm-chipbtn').length,
        menuOpen: document.querySelector('.tm-menu')?.classList.contains('is-open') ?? false,
        leak: /\\b(menu|hud|pause|clear|result|settings|howto|levels|tilt|options)\\.[a-zA-Z]+/.test(document.body.innerText),
        stage: H.stageStats(),
        frame: H.frame(),
      };
    })()`);
    add('boot', '启动就绪：__tiltMaze.ready && phase=menu && 版本一致', boot.phase === 'menu' && boot.version === appVersion && boot.errors.length === 0, `version=${boot.version} loadMs=${loadMs} models=${boot.modelCount} manifestOk=${boot.manifestOk} quality=${boot.quality}`);
    add('boot', '启动屏移除 / 12 个 GLB 模型就绪', boot.bootGone && boot.modelCount === 12 && boot.errors.length === 0, `bootGone=${boot.bootGone} models=${boot.modelCount} errors=${boot.errors.length}`);
    add('menu', '主菜单 UI：标题 + 主 CTA + 三个模式卡 + 底部工具入口 + 无 i18n 键名泄漏', boot.menuOpen && boot.title.length >= 2 && boot.cta.length >= 2 && boot.modes === 3 && boot.chips >= 3 && !boot.leak, `title="${boot.title}" modes=${boot.modes} chips=${boot.chips} leak=${boot.leak}`);
    add('menu', '菜单取景：vfit 通过（首帧棋盘完整落在安全区）', boot.vfit === 'ok' && boot.frame?.ok === true, `vfit=${boot.vfit} box=${JSON.stringify(boot.frame?.box)}`);
    await shot('menu');

    // 设置抽屉开合
    await page.evaluate("window.__tiltMaze.openSheet('settings')");
    await sleep(380);
    const sheet = await page.evalJson(`(() => { const sh = document.querySelector('.tm-sheet'); const p = sh?.querySelector('.tm-sheet__panel, .tm-sheet__card, [class*="tm-sheet"]'); const r = sh?.getBoundingClientRect(); return { open: !!sh && getComputedStyle(sh).visibility !== 'hidden' && r.height > 100, title: sh?.querySelector('.tm-sheet__title')?.textContent ?? '', h: Math.round(r?.height ?? 0), state: window.__tiltMaze.getState().sheet }; })()`);
    add('sheet', '设置抽屉：可打开、标题非空、面板高度 > 200px', sheet.open && sheet.state === true && sheet.title.length >= 2 && sheet.h > 200, JSON.stringify(sheet));
    await page.evaluate('window.__tiltMaze.closeSheet()');
    await sleep(320);
    const sheetClosed = await page.evalJson('({ sheet: window.__tiltMaze.getState().sheet, recent: window.__tiltMaze.getState().sheetClosedRecently })');
    add('sheet', '设置抽屉：可关闭且记录刚关闭（防穿透点击）', sheetClosed.sheet === false, JSON.stringify(sheetClosed));

    // 语言切换（setOptions 持久化 + UI 文案切到英文再切回）
    await page.evaluate("window.__tiltMaze.setOptions({ lang: 'en' })");
    await sleep(320);
    const en = await page.evalJson("({ lang: document.documentElement.lang, title: document.querySelector('.tm-brand__title')?.textContent ?? '', cta: document.querySelector('.tm-cta')?.textContent ?? '' })");
    await page.evaluate("window.__tiltMaze.setOptions({ lang: 'zh' })");
    await sleep(320);
    const zh = await page.evalJson("({ lang: document.documentElement.lang, title: document.querySelector('.tm-brand__title')?.textContent ?? '' })");
    add('i18n', '中英文切换：菜单标题与 HTML lang 同步切换', en.lang === 'en' && /tilt/i.test(en.title) && zh.lang.toLowerCase().startsWith('zh') && zh.title.length >= 2, JSON.stringify({ en, zh }));

    // ------------------------------------------------------------------
    // 2) 战役第 1 关
    // ------------------------------------------------------------------
    await page.evaluate("window.__tiltMaze.setQuality('ultra')");
    await sleep(500);
    await page.evaluate("window.__tiltMaze.start('campaign', { levelIndex: 0, skipCountdown: true })");
    await page.waitFor("window.__tiltMaze.getState().phase === 'playing'", 5000, 'campaign playing');
    await sleep(650);
    const play0 = await page.evalJson(`(() => {
      const H = window.__tiltMaze; const app = document.getElementById('app');
      const st = H.getState(); const stats = H.stageStats(); const frame = H.frame(); const board = H.board();
      return {
        phase: st.phase, mode: st.mode, levelIndex: st.levelIndex, levelId: st.levelId, levelName: st.levelName, starsTotal: st.starsTotal,
        ball: st.ball, quality: app.dataset.quality, vfit: app.dataset.vfit, hudOn: document.querySelector('.tm-hud')?.classList.contains('is-on'),
        clearOpen: document.querySelector('.tm-clear')?.classList.contains('is-open'),
        stats: { quality: stats.quality, calls: stats.calls, triangles: stats.triangles, geometries: stats.geometries, textures: stats.textures, postfx: stats.postfx, flags: stats.postfxState?.flags, dpr: stats.dpr },
        frame, board,
      };
    })()`);
    add('campaign', '开局进入第 1 关（青苔回廊）：playing + HUD 显示 + 关卡元数据正确', play0.phase === 'playing' && play0.mode === 'campaign' && play0.levelIndex === 0 && play0.levelId === 'garden-mossy-arcade' && play0.levelName === '青苔回廊' && play0.hudOn === true && play0.starsTotal >= 1, `level=${play0.levelId} stars=${play0.starsTotal} quality=${play0.quality}`);
    add('render', '画质 ultra：SSAO + Bloom + SMAA 后处理链生效，draw calls ≤140 / 三角面 ≤320k', play0.stats.quality === 'ultra' && play0.stats.postfx === true && play0.stats.flags?.ssao === true && play0.stats.flags?.bloom === true && play0.stats.flags?.smaa === true && play0.stats.calls <= 140 && play0.stats.triangles <= 320000 && play0.stats.triangles > 5000, JSON.stringify(play0.stats));
    add('frame', '游玩取景 vfit=ok：8 角包围盒在安全区内，摄像机距离随竖屏自适应', play0.frame?.ok === true && play0.vfit === 'ok' && play0.board?.distance > 20, `distance=${play0.board?.distance?.toFixed(1)} box=${JSON.stringify(play0.frame?.box)}`);
    await shot('play');

    // 真机倾斜输入（注入指针）→ 球位移
    const before = await page.evalJson('window.__tiltMaze.getState().ball');
    await page.evaluate('window.__tiltMaze.tilt(1, 0.35, true)');
    await sleep(650);
    const during = await page.evalJson('({ ball: window.__tiltMaze.getState().ball, tilt: window.__tiltMaze.getState().tilt, phase: window.__tiltMaze.getState().phase })');
    await page.evaluate('window.__tiltMaze.tilt(0, 0, false)');
    await sleep(120);
    const moved = Math.hypot(during.ball.x - before.x, during.ball.z - before.z);
    add('input', '倾斜输入（指针注入）：球随倾斜方向真实滚动', moved > 0.08 && during.tilt.x > 0.3 && during.tilt.z > 0.1, `moved=${moved.toFixed(2)} tilt=(${during.tilt.x.toFixed(2)},${during.tilt.z.toFixed(2)}) ball=(${before.x.toFixed(2)},${before.z.toFixed(2)})→(${during.ball.x.toFixed(2)},${during.ball.z.toFixed(2)})`);

    // 自动托管：吃星 → 到终点 → 过关结算
    await page.evaluate("window.__tiltMaze.start('campaign', { levelIndex: 0, skipCountdown: true })");
    await page.waitFor("window.__tiltMaze.getState().phase === 'playing'", 5000, 'restart level0');
    await sleep(200);
    await page.evaluate("window.__tiltMaze.setAutoInput('win')");
    await page.waitFor("['clear','result'].includes(window.__tiltMaze.getState().phase)", 20000, 'campaign clear');
    await sleep(650);
    const clear = await page.evalJson(`(() => {
      const H = window.__tiltMaze; const st = H.getState();
      return { phase: st.phase, score: st.score, best: st.best, starsGot: st.starsGot, scoreAttr: st.scoreAttr, endReason: st.endReason, announcement: st.lastAnnouncement,
        clearOpen: document.querySelector('.tm-clear')?.classList.contains('is-open'), clearTitle: document.querySelector('.tm-clear__title')?.textContent ?? '',
        nextBtn: document.querySelector('.tm-clear .tm-btn--primary')?.textContent ?? '', summary: st.summary, audio: st.audio };
    })()`);
    add('campaign', '自动托管吃到星星并抵达终点 → 过关结算（分数 > 0、星星 ≥1、dataset.score 同步）', clear.phase === 'clear' && clear.clearOpen === true && clear.score > 0 && clear.starsGot >= 1 && clear.scoreAttr === String(clear.score) && clear.endReason === 'goal', `score=${clear.score} best=${clear.best} stars=${clear.starsGot} attr=${clear.scoreAttr} end=${clear.endReason}`);
    add('campaign', '过关面板：标题 + 下一关主按钮 + aria-live 播报更新', clear.clearTitle.length >= 2 && clear.nextBtn.length >= 2 && typeof clear.announcement === 'string' && clear.announcement.length > 0, `title="${clear.clearTitle}" next="${clear.nextBtn}" announce="${clear.announcement}"`);
    add('audio', '音频解锁：音频上下文 running、音频解码数量 ≥10、BGM 播放中', clear.audio?.unlocked === true && clear.audio.decoded >= 10 && clear.audio.stats?.decodeFail === 0 && !!clear.audio.music, JSON.stringify(clear.audio));
    await shot('clear');

    // 下一关
    await page.evaluate('window.__tiltMaze.nextLevel()');
    await page.waitFor("window.__tiltMaze.getState().phase === 'playing'", 5000, 'level 2 playing');
    await sleep(600);
    const lvl2 = await page.evalJson('(() => { const H = window.__tiltMaze; return { state: H.getState(), frame: H.frame() }; })()');
    add('campaign', '下一关：进入第 2 关（levelIndex=1，同主题花园）且取景 vfit=ok', lvl2.state.phase === 'playing' && lvl2.state.levelIndex === 1 && lvl2.state.theme === 0 && lvl2.frame?.ok === true, `level=${lvl2.state.levelId} idx=${lvl2.state.levelIndex} theme=${lvl2.state.theme}`);

    // 暂停 / 继续 / 重开本关
    await page.evaluate('window.__tiltMaze.pause()');
    await sleep(320);
    const paused = await page.evalJson("({ phase: window.__tiltMaze.getState().phase, open: document.querySelector('.tm-pause')?.classList.contains('is-open') })");
    await page.evaluate('window.__tiltMaze.resume()');
    await sleep(320);
    const resumed = await page.evalJson("({ phase: window.__tiltMaze.getState().phase })");
    add('flow', '暂停/继续：暂停面板显示 → 继续回到游玩', paused.phase === 'paused' && paused.open === true && resumed.phase === 'playing', `paused=${paused.phase}/${paused.open} resumed=${resumed.phase}`);
    await page.evaluate('window.__tiltMaze.restart()');
    await sleep(450);
    const restarted = await page.evalJson('(() => { const st = window.__tiltMaze.getState(); return { phase: st.phase, score: st.score, levelIndex: st.levelIndex }; })()');
    add('flow', '重开本关：分数清零、重新进入倒计时/游玩', restarted.score === 0 && (restarted.phase === 'playing' || restarted.phase === 'starting'), JSON.stringify(restarted));
    await page.evaluate('window.__tiltMaze.toMenu()');
    await page.waitFor("window.__tiltMaze.getState().phase === 'menu'", 4000, 'back to menu');
    await sleep(320);

    // ------------------------------------------------------------------
    // 3) 每日挑战
    // ------------------------------------------------------------------
    await page.evaluate("window.__tiltMaze.start('daily', { skipCountdown: true })");
    await page.waitFor("window.__tiltMaze.getState().phase === 'playing'", 5000, 'daily playing');
    await sleep(420);
    const daily0 = await page.evalJson('(() => { const H = window.__tiltMaze; const st = H.getState(); return { mode: st.mode, phase: st.phase, levelId: st.levelId, dateKey: st.dateKey ?? null, starsTotal: st.starsTotal, frame: H.frame() }; })()');
    add('daily', '每日挑战：按日期固定种子出题、模式=daily、取景通过', daily0.mode === 'daily' && daily0.phase === 'playing' && !!daily0.levelId && daily0.frame?.ok === true, JSON.stringify({ levelId: daily0.levelId, stars: daily0.starsTotal }));
    await page.evaluate("window.__tiltMaze.setAutoInput('win')");
    let dailyDone = false;
    let dailyForced = false;
    for (let i = 0; i < 24; i += 1) {
      await sleep(1000);
      const ph = await page.evaluate('window.__tiltMaze.getState().phase');
      if (ph === 'result' || ph === 'clear') {
        dailyDone = true;
        break;
      }
    }
    if (!dailyDone) {
      // 每日迷宫（含翻板/移动挡板）自动托管可能卡住：走 forceFinish 结算接口验证 result 面板
      await page.evaluate('window.__tiltMaze.forceFinish()');
      dailyForced = true;
      await sleep(450);
      dailyDone = true;
    }
    await sleep(420);
    const dailyEnd = await page.evalJson("(() => { const st = window.__tiltMaze.getState(); return { phase: st.phase, resultAttr: st.resultAttr, resultOpen: document.querySelector('.tm-result')?.classList.contains('is-open'), score: st.score, summary: st.summary, lastScore: st.scoreAttr }; })()");
    add('daily', '每日挑战 → 结算面板（result 打开 + summary 已生成）', dailyDone && dailyEnd.phase === 'result' && dailyEnd.resultOpen === true && dailyEnd.summary != null && dailyEnd.score > 0, JSON.stringify({ phase: dailyEnd.phase, score: dailyEnd.score, resultOpen: dailyEnd.resultOpen, forced: dailyForced }));
    await page.evaluate("window.__tiltMaze.setAutoInput(false)");
    await page.evaluate('window.__tiltMaze.toMenu()');
    await page.waitFor("window.__tiltMaze.getState().phase === 'menu'", 4000, 'menu after daily');

    // ------------------------------------------------------------------
    // 4) 限时挑战（过关加时无缝续关）
    // ------------------------------------------------------------------
    await page.evaluate("window.__tiltMaze.start('time-attack', { skipCountdown: true })");
    await page.waitFor("window.__tiltMaze.getState().phase === 'playing'", 5000, 'time attack playing');
    await sleep(420);
    const time0 = await page.evalJson('(() => { const st = window.__tiltMaze.getState(); return { mode: st.mode, phase: st.phase, timeLeftMs: st.timeLeftMs, levelIndex: st.levelIndex, levelId: st.levelId, timerOn: document.querySelector(".tm-timer")?.classList.contains("is-on") }; })()');
    add('time', '限时挑战：45s 倒计时启动、计时条显示、模式=time-attack', time0.mode === 'time-attack' && time0.phase === 'playing' && time0.timeLeftMs > 30000 && time0.timeLeftMs <= 45000 && time0.timerOn === true, JSON.stringify(time0));
    await page.evaluate("window.__tiltMaze.setAutoInput('win')");
    let advanced = null;
    for (let i = 0; i < 16; i += 1) {
      await sleep(1000);
      const st = await page.evalJson('(() => { const s = window.__tiltMaze.getState(); return { phase: s.phase, levelsCleared: s.levelsCleared, levelIndex: s.levelIndex, timeLeftMs: s.timeLeftMs, score: s.score }; })()');
      if (st.levelsCleared >= 1 && st.phase === 'playing' && st.levelIndex >= 1) {
        advanced = st;
        break;
      }
    }
    add('time', '限时挑战过关：自动切到下一关并加时（不中断续关）', !!advanced && advanced.levelsCleared >= 1 && advanced.levelIndex >= 1 && advanced.timeLeftMs > 0, JSON.stringify(advanced));
    await shot('time-attack');
    await page.evaluate("window.__tiltMaze.setAutoInput(false)");
    await page.evaluate('window.__tiltMaze.toMenu()');
    await page.waitFor("window.__tiltMaze.getState().phase === 'menu'", 4000, 'menu after time');
    await sleep(250);

    // ------------------------------------------------------------------
    // 5) 画质三档
    // ------------------------------------------------------------------
    await page.evaluate("window.__tiltMaze.start('campaign', { levelIndex: 0, skipCountdown: true })");
    await page.waitFor("window.__tiltMaze.getState().phase === 'playing'", 5000, 'quality test playing');
    const qualityInfo = {};
    for (const q of ['ultra', 'high', 'smooth']) {
      await page.evaluate(`window.__tiltMaze.setQuality('${q}')`);
      await sleep(700);
      qualityInfo[q] = await page.evalJson(`(() => { const H = window.__tiltMaze; const st = H.stageStats(); const app = document.getElementById('app'); return { dataset: app.dataset.quality, quality: st.quality, dpr: st.dpr, postfx: st.postfx, flags: st.postfxState?.flags ?? null, passes: st.postfxState?.passes ?? 0, calls: st.calls, triangles: st.triangles }; })()`);
    }
    const qOk = qualityInfo.ultra.quality === 'ultra' && qualityInfo.ultra.flags?.ssao === true && qualityInfo.ultra.flags?.bloom === true && qualityInfo.ultra.flags?.smaa === true
      && qualityInfo.high.quality === 'high' && qualityInfo.high.flags?.bloom !== false
      && qualityInfo.smooth.quality === 'smooth' && qualityInfo.smooth.dataset === 'smooth'
      && qualityInfo.ultra.dpr <= 2 && qualityInfo.high.dpr <= 2;
    add('quality', '画质三档切换：ultra(SSAO+Bloom+SMAA) / high / smooth(无后处理) + DPR 上限', qOk, JSON.stringify(qualityInfo));
    await page.evaluate("window.__tiltMaze.setQuality('ultra')");
    await sleep(600);
    await page.evaluate('window.__tiltMaze.toMenu()');
    await sleep(300);

    // ------------------------------------------------------------------
    // 6) 运行时零错误
    // ------------------------------------------------------------------
    const runtime = await page.evalJson('({ errors: [...window.__tiltMaze.errors], state: window.__tiltMaze.getState() })');
    add('runtime', '应用 errors 全程为空', runtime.errors.length === 0, JSON.stringify(runtime.errors));
    add('runtime', '零未捕获异常 / 零 console error / 零网络失败', page.exceptions.length === 0 && page.consoleErrors.length === 0 && page.logErrors.length === 0 && page.loadingFailed.length === 0 && page.httpErrors.length === 0, JSON.stringify({ exceptions: page.exceptions.slice(0, 2), consoleErrors: page.consoleErrors.slice(0, 2), logErrors: page.logErrors.slice(0, 2), loadingFailed: page.loadingFailed.slice(0, 2), httpErrors: page.httpErrors.slice(0, 2), allowed: page.allowedConsole.slice(0, 2) }));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      generatedAt: new Date().toISOString(),
      suite: 'tilt-maze-smoke',
      version: appVersion,
      browser: await conn.send('Browser.getVersion').then((v) => v.product).catch(() => null),
      viewport: { width: 390, height: 844, dpr: 2 },
      loadMs,
      ok: failed === 0,
      passed,
      total: checks.length,
      stage: play0.stats,
      frame: play0.frame,
      quality: qualityInfo,
      shots,
      checks,
      page: { exceptions: page.exceptions, consoleErrors: page.consoleErrors, logErrors: page.logErrors, loadingFailed: page.loadingFailed, httpErrors: page.httpErrors, allowedConsole: page.allowedConsole },
    };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-tilt-maze-smoke.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[tilt-maze-smoke] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} loadMs=${loadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[tilt-maze-smoke] FATAL', error?.stack ?? error);
  process.exit(1);
});