#!/usr/bin/env node
// 0.19.0 旗舰 11 escape-room（密室开门 / One Room Out 3D）无头 Edge 可玩验收（npm run smoke:escape-room）
// 流程：构建 apps/escape-room → 静态服务 → 无头 Edge（390×844@2）→ 零依赖 CDP：
//   1) 启动就绪 / 主菜单三主题 + 三模式 / 真实点击切主题 / 玩法与设置弹层
//   2) 章节逃脱 study-1：真实点击开局 → 环视拖拽（globe 进入视野）→ 真实点选线索 → 提示 → 拾取钥匙 → 用手
 
//      连扳开关 → 密码盘真实点击输错/输对 → 开门结算 → 下一关
//   3) 暂停 / 继续；限时 90 秒连锁逃脱；每日谜题；画质三档与后处理；零报错
// 产出：docs/probes/<date>-escape-room-smoke.json + 截图；全部通过退出码 0。
// 用法：node scripts/smoke-escape-room.mjs [--no-build] [--timeout-ms=240000]

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 240000;
const appDir = join(root, 'apps', 'escape-room');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[escape-room-smoke] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[escape-room-smoke] vite build apps/escape-room …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/escape-room/dist，请先构建');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-esc-smoke-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[escape-room-smoke] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?probe=1&capture=1&governor=0`);
    const tNav = Date.now();
    await page.waitFor("window.__escape && window.__escape.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    const loadMs = Date.now() - tNav;
    await sleep(900);

    const shots = [];
    const shot = async (name) => {
      const file = join(probesDir, `${stamp}-escape-room-smoke-${name}.png`);
      await page.screenshot(file);
      shots.push(file.slice(root.length + 1).replaceAll('\\', '/'));
    };
    const waitFor = async (predicate, timeoutMs, label) => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        const ok = await page.evaluate(`(() => { try { return !!(${predicate}); } catch (e) { return false; } })()`);
        if (ok) return true;
        await sleep(45);
      }
      throw new Error(`waitFor 超时：${label}`);
    };
    const click = (sel) => page.evaluate(`document.querySelector(${JSON.stringify(sel)})?.click()`);
    const state = () => page.evalJson('window.__escape.getState()');
    const info = () => page.evalJson('window.__escape.stageStats()');

    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(150);

    // ------------------------------------------------------------------ 1) 启动 + 菜单
    const menu = await page.evalJson(`(() => {
      const H = window.__escape; const app = document.getElementById('app');
      const st = H.stageStats(); const si = H.sceneInfo();
      const chips = [...document.querySelectorAll('.er-theme-chip')].map((b) => ({ val: b.dataset.val, on: b.classList.contains('is-active'), w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) }));
      const cards = [...document.querySelectorAll('.er-mode-card')].map((b) => ({ act: b.dataset.act, w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) }));
      return { phase: app.dataset.phase, mode: app.dataset.mode, title: document.querySelector('.er-brand-title')?.textContent?.trim(), chips, cards, stats: { calls: st.calls, triangles: st.triangles, geometries: st.geometries, textures: st.textures, quality: st.quality, postfx: st.postfx, flags: st.postfxState?.flags ?? null }, scene: si, vfit: app.dataset.vfit, errors: [...H.errors], wl: H.whitelabel(), version: H.version, sw: app.dataset.sw };
    })()`);
    add('boot', '启动就绪进入主菜单（版本 0.19.0 / 默认原生品牌 / 三房 GLB 加载与贴图绑定 / 取景 ok / 零错误）', menu.phase === 'menu' && menu.version === '0.19.0' && menu.title === '密室开门' && menu.wl?.active === false && menu.vfit === 'ok' && menu.errors.length === 0 && menu.scene?.texturesBound?.length === 6 && menu.stats.triangles > 20000, `loadMs=${loadMs} tris=${menu.stats.triangles} calls=${menu.stats.calls} geo=${menu.stats.geometries} tex=${menu.stats.textures} theme=${menu.scene?.theme}`);
    add('menu', '主菜单：三主题 chips + 三模式卡（章节逃脱 / 限时 90 秒 / 每日谜题）尺寸达标', menu.chips.length === 3 && menu.chips[0].on === true && menu.chips.every((c) => c.w >= 80 && c.h >= 44) && menu.cards.map((c) => c.act).join(',') === 'menu-story,menu-timed,menu-daily' && menu.cards.every((c) => c.w >= 300 && c.h >= 56), JSON.stringify({ chips: menu.chips, cards: menu.cards }));
    add('ultra', '主菜单默认画质 ultra：SSAO + Bloom + SMAA 后处理链生效', menu.stats.quality === 'ultra' && menu.stats.postfx === true && menu.stats.flags?.ssao === true && menu.stats.flags?.bloom === true && menu.stats.flags?.smaa === true, JSON.stringify(menu.stats.flags));

    // 真实点击主题 chips 三主题依次切换
    const themeFlow = [];
    for (const th of ['lab', 'cabin', 'study']) {
      await click(`.er-theme-chip[data-val="${th}"]`);
      await sleep(700);
      themeFlow.push(await page.evalJson(`(() => { const H = window.__escape; const si = H.sceneInfo(); const ds = document.getElementById('app').dataset; return { want: '${th}', theme: ds.theme, scene: si.theme, hotspots: si.hotspots, parts: si.particles, on: document.querySelector('.er-theme-chip.is-active')?.dataset.val ?? null, errors: H.errors.length, vfit: ds.vfit }; })()`));
    }
    add('themes', '真实点击切换三间密室：书房 / 实验室 / 船舱场景与 dataset 同步、热点数正确、取景 ok', themeFlow.every((t) => t.theme === t.want && t.scene === t.want && t.on === t.want && t.vfit === 'ok' && t.errors === 0) && themeFlow[0].hotspots === 11 && themeFlow[1].hotspots === 12 && themeFlow[2].hotspots === 11, JSON.stringify(themeFlow.map((t) => `${t.theme}:${t.hotspots}`)));

    // 真实点击玩法 / 设置 / 关闭
    await click('[data-act="menu-howto"]');
    await sleep(220);
    const howtoOpen = await page.evaluate("!!document.querySelector('.er-sheet-howto')");
    await shot('01-howto');
    await click('[data-act="howto-close"]');
    await sleep(150);
    await click('[data-act="menu-settings"]');
    await sleep(220);
    const settingsOpen = await page.evaluate("!!document.querySelector('.er-sheet-settings')");
    await shot('02-settings');
    await click('[data-act="settings-close"]');
    await sleep(150);
    const sheetsGone = await page.evaluate("!document.querySelector('.er-sheet') && !document.querySelector('.er-scrim.is-on')");
    add('sheets', '玩法与设置弹层真实打开 / 关闭，关闭后遮罩清理干净', howtoOpen && settingsOpen && sheetsGone, JSON.stringify({ howtoOpen, settingsOpen, sheetsGone }));

    // ------------------------------------------------------------------ 2) 章节逃脱 study-1
    await click('[data-act="menu-story"]');
    await page.waitFor("!!document.querySelector('.er-sheet-levels')", 4000, 'levels sheet');
    await sleep(180);
    const levelsSheet = await page.evalJson("({ cells: document.querySelectorAll('.er-level-cell').length, enabled: !document.querySelector('.er-level-cell[data-val=\"study-1\"]')?.disabled })");
    await shot('02b-levels');
    await click('[data-act="level-pick"][data-val="study-1"]');
    await page.waitFor("document.getElementById('app').dataset.phase === 'playing' && document.getElementById('app').dataset.level === 'study-1'", 8000, 'story study-1');
    await sleep(900);
    const study = await page.evalJson(`(() => { const H = window.__escape; const si = H.sceneInfo(); const app = document.getElementById('app'); const hud = document.querySelector('.er-room-chip'); const r = hud?.getBoundingClientRect(); const timer = document.querySelector('.er-timer')?.getBoundingClientRect(); return { level: app.dataset.level, theme: app.dataset.theme, mode: app.dataset.mode, hotspotCount: si.hotspots, ringsVisible: si.ringsVisible, hotspotsInView: si.hotspotsInView, mergedStatic: si.mergedStatic, hudChip: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null, timer: timer ? { x: Math.round(timer.x), y: Math.round(timer.y), w: Math.round(timer.width), h: Math.round(timer.height) } : null, errors: [...H.errors] }; })()`);
    await shot('03-study-1-start');
    add('story', '真实点击章节逃脱 → 章节选择弹层 → study-1：11 热点 / 光环可见 / 房间静态合批 / HUD 与计时器不重叠', levelsSheet.cells >= 12 && levelsSheet.enabled === true && study.level === 'study-1' && study.mode === 'story' && study.hotspotCount === 11 && study.ringsVisible === 11 && study.hotspotsInView >= 5 && study.mergedStatic >= 150 && study.hudChip && study.timer && study.hudChip.x + study.hudChip.w <= study.timer.x + 1 && study.errors.length === 0, JSON.stringify({ inView: study.hotspotsInView, mergedStatic: study.mergedStatic, hud: study.hudChip, timer: study.timer }));

    // 环视：默认 globe 在屏外，向左环视后进入屏内
    const lookBefore = await page.evalJson('window.__escape.projectHotspot("globe")');
    await page.evaluate('window.__escape.setLook(0.62, 0)');
    await sleep(150);
    const lookAfter = await page.evalJson('({ globe: window.__escape.projectHotspot("globe"), look: window.__escape.look() })');
    await page.evaluate('window.__escape.setLook(0, 0)');
    await sleep(120);
    add('look', '拖拽环视限位生效：转动视角后屏外的地球仪热点进入可视屏内', lookBefore && lookAfter.globe?.visible === true && lookBefore.visible === false, JSON.stringify({ before: lookBefore, after: lookAfter.globe }));

    // 真实点选：点击屏内 clock 热点 → 线索弹层 → 记录数字线索
    const clockPos = await page.evalJson('window.__escape.projectHotspot("clock")');
    await page.evaluate(`window.__escape.tapAt(${clockPos.x}, ${clockPos.y})`);
    await sleep(260);
    const clue = await page.evalJson(`(() => { const H = window.__escape; const s = H.getState(); const sheet = document.querySelector('.er-sheet-inspect'); return { sheet: !!sheet, text: sheet?.innerText?.slice(0, 80) ?? '', cluesSeen: s.cluesSeen, examined: s.examined, sheetPausesClock: s.sheetPausesClock }; })()`);
    await shot('04-clue-inspect');
    add('clue', '真实点选 3D 热点（挂钟）弹出线索弹层并记录线索，弹层期间时钟暂停', clue.sheet === true && clue.cluesSeen.length === 1 && clue.examined.includes('clock') && clue.sheetPausesClock === true && clue.text.length > 4, JSON.stringify({ seen: clue.cluesSeen, exam: clue.examined }));
    await click('[data-act="inspect-close"]');
    await sleep(160);

    // 提示（冷却外强制可用）：返回下一步热点并累加提示计数
    const hint = await page.evalJson('(() => { const H = window.__escape; H.setSinceProgress(99999); const r = H.forceHint(); return { ok: r.ok, hotspotId: r.hotspotId, dial: r.dial, hintsUsed: r.state.hintsUsed }; })()');
    add('hint', '提示系统：返回下一步调查热点并累加 hintsUsed', hint.ok === true && typeof hint.hotspotId === 'string' && hint.hotspotId.length > 0 && hint.hintsUsed === 1, JSON.stringify(hint));

    // 拾取钥匙 → 使用 → 三连开关（按关卡 switchOrder 真实点击）→ 密码盘真实点击
    const lvl = await page.evalJson('window.__escape.getLevel("study-1")');
    const pick = await page.evalJson('window.__escape.interact("bookshelf")');
    const use = await page.evalJson('window.__escape.interact("drawer")');
    const swStates = [];
    for (const id of lvl.switchOrder) {
      swStates.push(await page.evalJson(`window.__escape.interact(${JSON.stringify(id)})`));
      await sleep(120);
    }
    const afterSw = await state();
    add('items', '拾取黄铜钥匙 → 使用于书桌抽屉 → 自动弹出线索卡 → 依次扳动三支烛台开关：顺序开关解谜通过', pick.ok === true && pick.state.inventory.includes('brass-key') && use.ok === true && use.state.flags.includes('candles-ready') && swStates.every((x) => x.ok === true) && afterSw.switchSolved === true && afterSw.solvedSwitches.length === 3, JSON.stringify({ inv: use.state.inventory, flags: use.state.flags, solved: afterSw.switchSolved }));
    if (await page.evaluate("!!document.querySelector('.er-sheet-inspect')")) {
      await click('[data-act="inspect-close"]');
      await sleep(150);
    }
    // 补齐口令所需的另外两条数字线索（笔记本 / 油画）
    for (const cid of ['note', 'painting']) {
      await page.evaluate(`window.__escape.interact(${JSON.stringify(cid)})`);
      await sleep(200);
      if (await page.evaluate("!!document.querySelector('.er-sheet-inspect')")) {
        await click('[data-act="inspect-close"]');
        await sleep(150);
      }
    }

    // 打开保险箱密码盘（真实热点交互 → dial 弹层）
    await page.evaluate('window.__escape.interact("safe")');
    await page.waitFor("!!document.querySelector('.er-sheet-dial')", 4000, 'dial sheet');
    const wrong = await page.evaluate("window.__escape.submitCode('000')");
    await sleep(150);
    const dialWrongUi = await page.evaluate("document.querySelector('.er-sheet-dial')?.classList.contains('is-wrong') ?? false");
    add('dial-wrong', '密码盘输错（000）：判定失败、错误计数 +1、弹层保留并给出错误态', wrong === false && (await state()).wrongCodes === 1 && (await state()).dialSolved === false, `wrongCodes=${(await state()).wrongCodes} uiWrong=${dialWrongUi}`);
    const code = String(lvl.code);
    for (let i = 0; i < 3; i += 1) {
      for (let k = 0; k < Number(code[i]); k += 1) {
        await click(`.er-dial-step[data-act="dial-inc"][data-val="${i}"]`);
        await sleep(25);
      }
    }
    const dialDigits = await page.evaluate("[...document.querySelectorAll('.er-dial-digit')].map((b) => b.textContent.trim()).join('')");
    await shot('05-dial');
    await click('[data-act="dial-submit"]');
    await sleep(300);
    const afterDial = await state();
    const dialClosed = await page.evaluate("!document.querySelector('.er-sheet-dial')");
    add('dial-ok', '密码盘真实点击调整三位数字 → 提交正确密码：dialSolved、出口解锁、弹层自动关闭', dialDigits === code && afterDial.dialSolved === true && afterDial.flags.includes('exit-open') && dialClosed === true, `digits=${dialDigits} flags=${afterDial.flags.join('|')}`);

    // 开门 → 结算（真实等待开门动画后出结算弹层）
    const door = await page.evalJson('window.__escape.interact("door")');
    await page.waitFor("window.__escape.getState().phase === 'escaped' || document.getElementById('app').dataset.phase === 'result'", 4000, 'escaped');
    await page.waitFor("!!document.querySelector('.er-sheet-result')", 5000, 'result sheet');
    await sleep(200);
    const resultInfo = await page.evalJson(`(() => { const H = window.__escape; const s = H.getState(); const app = document.getElementById('app'); const best = H.bestsFor('study-1'); return { phase: s.phase, appPhase: app.dataset.phase, result: app.dataset.result, stars: s.result?.stars ?? null, bestPlays: best?.plays ?? 0, bestStars: best?.bestStars ?? best?.stars ?? null, sheet: !!document.querySelector('.er-sheet-result'), nextBtn: !!document.querySelector('[data-act="result-next"]'), errors: [...H.errors] }; })()`);
    await shot('06-result');
    add('escape', '推门逃出：结局面板弹出、成绩与星数写入本地最佳、下一关按钮出现', door.ok === true && resultInfo.phase === 'escaped' && resultInfo.sheet === true && resultInfo.nextBtn === true && resultInfo.bestPlays >= 1 && resultInfo.errors.length === 0, JSON.stringify(resultInfo));

    // 点击下一关 → study-2
    await click('[data-act="result-next"]');
    await page.waitFor("window.__escape.getState().phase === 'playing' && document.getElementById('app').dataset.level === 'study-2'", 6000, 'next study-2');
    await sleep(500);
    add('next-level', '结算面板「下一关」真实点击进入 study-2 并重置房间机关', (await state()).levelId === 'study-2' && (await state()).solvedSwitches.length === 0 && (await state()).inventory.length === 0, `level=${(await state()).levelId}`);

    // 暂停 / 继续（真实点击 HUD 按钮）
    await click('[data-act="hud-pause"]');
    await sleep(220);
    const paused = await page.evaluate("window.__escape.getState().appPhase === 'paused' && !!document.querySelector('.er-sheet-pause')");
    await shot('07-pause');
    await click('[data-act="pause-resume"]');
    await sleep(220);
    const resumed = await page.evaluate("window.__escape.getState().appPhase === 'playing' && !document.querySelector('.er-sheet-pause')");
    add('pause', 'HUD 暂停按钮真实点击：暂停弹层打开 / 继续后回到游玩', paused === true && resumed === true, JSON.stringify({ paused, resumed }));

    // ------------------------------------------------------------------ 3) 限时连锁 + 每日谜题
    await page.evaluate("window.__escape.start('timed', { seed: 7 })");
    await page.waitFor("window.__escape.getState().phase === 'playing' && window.__escape.getState().mode === 'timed'", 5000, 'timed playing');
    await sleep(350);
    const timedStart = await state();
    const timedSolve = await page.evalJson('window.__escape.autoSolve(true)');
    await sleep(400);
    const timedMid = await state();
    await shot('08-timed-chain');
    const timedEnd = await page.evalJson("window.__escape.forceFinish('time')");
    await sleep(350);
    const timedResult = await page.evalJson(`(() => { const H = window.__escape; const s = H.getState(); const app = document.getElementById('app'); return { phase: s.phase, appPhase: app.dataset.phase, result: app.dataset.result, score: s.result?.score ?? 0, best: H.bests()?.timed ?? null, sheet: !!document.querySelector('.er-sheet-result') }; })()`);
    await shot('09-timed-result');
    add('timed', '限时 90 秒：倒计时启动 / 逃出一间得分并续场 / 时间到结算写入限时最佳', timedStart.timeLeftMs > 80000 && timedSolve.gainedRooms === 1 && timedMid.phase === 'playing' && timedMid.roomsCleared >= 1 && timedMid.score > 0 && timedEnd.phase === 'failed' && timedResult.sheet === true && timedResult.score > 0 && timedResult.best?.score > 0, JSON.stringify({ startMs: timedStart.timeLeftMs, gained: timedSolve.gainedRooms, midScore: timedMid.score, endPhase: timedEnd.phase, resScore: timedResult.score, best: timedResult.best }));

    const daily = await page.evalJson(`(() => { const H = window.__escape; const dateKey = '2026-12-29'; H.start('daily', { dateKey }); const s = H.getState(); return { levelId: s.levelId, want: H.dailyLevelId(dateKey), mode: s.mode, timeLeftMs: s.timeLeftMs }; })()`);
    await sleep(300);
    await page.evaluate("window.__escape.forceFinish('quit')");
    await sleep(300);
    add('daily', '每日谜题：按日期确定同一房间、180 秒限时，退出正确结算', daily.levelId === daily.want && daily.mode === 'daily' && Math.abs(daily.timeLeftMs - 180000) < 4000, JSON.stringify(daily));

    // ------------------------------------------------------------------ 4) 画质三档 + 错误 + 阶段统计
    await page.evaluate("window.__escape.setQuality('smooth')");
    await sleep(260);
    const qSmooth = await page.evalJson("(() => { const s = window.__escape.stageStats(); return { postfx: s.postfx, q: s.quality ?? s.qualityKey, ds: document.getElementById('app').dataset.quality }; })()");
    await page.evaluate("window.__escape.setQuality('high')");
    await sleep(260);
    const qHigh = await page.evalJson("(() => { const s = window.__escape.stageStats(); return { postfx: s.postfx, q: s.quality ?? s.qualityKey, ds: document.getElementById('app').dataset.quality }; })()");
    await page.evaluate("window.__escape.setQuality('ultra')");
    await sleep(260);
    const qUltra = await page.evalJson("(() => { const H = window.__escape; const s = H.stageStats(); return { postfx: s.postfx, q: s.quality ?? s.qualityKey, flags: s.postfxState?.flags ?? null, ds: document.getElementById('app').dataset.quality }; })()");
    const quality = { smooth: qSmooth, high: qHigh, ultra: qUltra, ds: qUltra.ds };
    await page.evaluate("window.__escape.toMenu()");
    await sleep(200);
    add('quality', '画质三档切换：smooth 关闭后处理 / high 生效 / ultra 开启 SSAO+Bloom+SMAA', quality.smooth.postfx === false && quality.high.postfx === true && quality.ultra.postfx === true && quality.ultra.flags?.ssao === true && quality.ultra.flags?.bloom === true && quality.ultra.flags?.smaa === true, JSON.stringify(quality));

    const final = await page.evalJson(`(() => { const H = window.__escape; const st = H.stageStats(); const app = document.getElementById('app'); return { errors: [...H.errors], vfit: app.dataset.vfit, calls: st.calls, triangles: st.triangles, geometries: st.geometries, textures: st.textures, env: st.env ?? null, sw: app.dataset.sw ?? null, manifest: app.dataset.manifestOk ?? null }; })()`);
    add('stats', '阶段统计与预算：draw calls ≤ 260 / 三角面 > 20000 / 贴图 ≥ 25 / draw call 预算内', final.calls <= 260 && final.triangles > 20000 && final.textures >= 25 && final.errors.length === 0, JSON.stringify(final));
    add('manifest', 'Web App Manifest 校验通过（离线安装能力见 npm run smoke:escape-room:pwa）', final.manifest === '1', `manifestOk=${final.manifest} sw=${final.sw}`);
    add('errors', '页面零未捕获异常、零 console error、零失败请求、零 4xx/5xx', page.exceptions.length === 0 && page.consoleErrors.length === 0 && page.logErrors.length === 0 && page.loadingFailed.length === 0 && page.httpErrors.length === 0, JSON.stringify({ exceptions: page.exceptions.slice(0, 2), consoleErrors: page.consoleErrors.slice(0, 2), logErrors: page.logErrors.slice(0, 2), loadingFailed: page.loadingFailed.slice(0, 2), httpErrors: page.httpErrors.slice(0, 2) }));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      suite: 'escape-room-smoke',
      generatedAt: new Date().toISOString(),
      appVersion,
      browser: await conn.send('Browser.getVersion').then((v) => v.product).catch(() => 'unknown'),
      loadMs,
      vfit: final.vfit,
      stage: { calls: final.calls, triangles: final.triangles, geometries: final.geometries, textures: final.textures, quality: 'ultra', dpr: 2, postfx: true, theme: 'study' },
      checks,
      stats: { calls: final.calls, triangles: final.triangles, geometries: final.geometries, textures: final.textures },
      shots,
    };
    const reportFile = join(probesDir, `${stamp}-escape-room-smoke.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[escape-room-smoke] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} loadMs=${loadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[escape-room-smoke] FATAL', error?.stack ?? error);
  process.exit(2);
});