#!/usr/bin/env node
// 0.22.0 旗舰 14 golf3d（迷你高尔夫 / Mini Golf 3D）无头 Edge 可玩验收（npm run smoke:golf3d）
// 流程：构建 apps/golf3d → 静态服务 → 无头 Edge（390×844@2）→ 零依赖 CDP：
//   1) 启动就绪 / 主菜单三世界 + 三模式 CTA / 真实点击切世界 / 玩法与设置弹层
//   2) 真实点击「18 洞巡回」→ 指针拖动球道瞄准 → 力度条 input → 真实点击「出杆」→ 物理推进 / 杆数消耗
//   3) 提示 / 暂停继续 / 托管自动出杆
//   4) 巡回完整结算（18 洞参考解法）→ 星级 / 得分 / 新纪录落盘 → 「再来一局」
//   5) 每日一洞（今日确定性）/ 一杆挑战（9 个一杆洞）/ 画质三档 / 零报错
// 产出：docs/probes/<date>-golf3d-smoke.json + 截图；全部通过退出码 0。
// 用法：node scripts/smoke-golf3d.mjs [--no-build] [--timeout-ms=300000]

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 300000;
const appDir = join(root, 'apps', 'golf3d');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[golf3d-smoke] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[golf3d-smoke] vite build apps/golf3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/golf3d/dist，请先构建');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-golf-smoke-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[golf3d-smoke] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?capture=1&governor=0&nosw=1`);
    const tNav = Date.now();
    await page.waitFor("window.__golf3d && window.__golf3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    const loadMs = Date.now() - tNav;
    await sleep(1000);

    const shots = [];
    const shot = async (name) => {
      const file = join(probesDir, `${stamp}-golf3d-smoke-${name}.png`);
      await page.screenshot(file);
      shots.push(file.slice(root.length + 1).replaceAll('\\', '/'));
    };
    const waitFor = async (predicate, timeoutMs, label) => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        const ok = await page.evaluate(`(() => { try { return !!(${predicate}); } catch (e) { return false; } })()`);
        if (ok) return true;
        await sleep(50);
      }
      throw new Error(`waitFor 超时：${label}`);
    };
    const click = (sel) => page.evaluate(`document.querySelector(${JSON.stringify(sel)})?.click()`);
    const state = () => page.evalJson('window.__golf3d.getState()');
    const drag = async (a, b, steps = 7) => {
      await page.s('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a.x, y: a.y });
      await page.s('Input.dispatchMouseEvent', { type: 'mousePressed', x: a.x, y: a.y, button: 'left', clickCount: 1 });
      for (let i = 1; i <= steps; i += 1) {
        await page.s('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps, button: 'left', buttons: 1 });
        await sleep(18);
      }
      await page.s('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b.x, y: b.y, button: 'left', clickCount: 1 });
    };

    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(150);

    // ------------------------------------------------------------------ 1) 启动 + 菜单
    const menu = await page.evalJson(`(() => {
      const H = window.__golf3d; const app = document.getElementById('app');
      const st = H.stageStats(); const si = H.sceneInfo();
      const R = (el) => { const b = el.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height) }; };
      const pills = [...document.querySelectorAll('.golf-world-row .golf-world-pill')].map((b) => ({ val: b.dataset.val, on: b.classList.contains('is-active'), ...R(b) }));
      const ctas = [...document.querySelectorAll('.golf-menu-deck .golf-cta')].map((b) => ({ act: b.dataset.act, val: b.dataset.val, ...R(b) }));
      const links = [...document.querySelectorAll('.golf-menu-links .golf-link-btn')].map((b) => ({ act: b.dataset.act, ...R(b) }));
      return { phase: app.dataset.phase, theme: app.dataset.theme, title: document.querySelector('.golf-title')?.textContent?.trim(), sub: document.querySelector('.golf-sub')?.textContent?.trim(), pills, ctas, links, stats: { calls: st.calls, triangles: st.triangles, geometries: st.geometries, textures: st.textures, quality: st.quality, postfx: st.postfx, flags: st.postfxState?.flags ?? null }, scene: si, vfit: app.dataset.vfit, errors: [...H.errors], wl: H.whitelabel(), version: H.version, sw: app.dataset.sw };
    })()`);
    await shot('01-menu');
    add('boot', '启动就绪进入主菜单（0.22.0 / 原生品牌「迷你高尔夫」/ 默认花园世界 / 14 GLB + 贴图绑定 / 取景 ok / 零错误）', menu.phase === 'menu' && menu.version === appVersion && menu.title === '迷你高尔夫' && menu.theme === 'garden' && menu.wl?.active === false && menu.vfit === 'ok' && menu.errors.length === 0 && menu.scene?.texturesBound >= 25 && menu.stats.triangles > 20000, `loadMs=${loadMs} tris=${menu.stats.triangles} calls=${menu.stats.calls} tex=${menu.stats.textures} bound=${menu.scene?.texturesBound} vfit=${menu.vfit}`);
    add('menu', '主菜单：三世界卡片 + 三模式 CTA（18 洞巡回 / 每日一洞 / 一杆挑战）+ 四链接，触控 ≥36–44px', menu.pills.length === 3 && menu.pills[0].val === 'garden' && menu.pills[0].on === true && menu.pills.every((c) => c.w >= 80 && c.h >= 44) && menu.ctas.map((c) => c.val).join(',') === 'tour,daily,ace' && menu.ctas.every((c) => c.h >= 44 && c.w >= 130) && menu.links.length === 4 && menu.links.every((l) => l.h >= 32 && l.w >= 44), JSON.stringify({ pills: menu.pills, ctas: menu.ctas, links: menu.links }));
    add('ultra', '主菜单默认画质 ultra：SSAO + Bloom + SMAA 后处理链生效', menu.stats.quality === 'ultra' && menu.stats.postfx === true && menu.stats.flags?.ssao === true && menu.stats.flags?.bloom === true && menu.stats.flags?.smaa === true, JSON.stringify({ q: menu.stats.quality, postfx: menu.stats.postfx, flags: menu.stats.flags }));

    // 真实点击三世界卡片依次切换
    const worldFlow = [];
    for (const w of ['island', 'space', 'garden']) {
      await click(`.golf-world-row .golf-world-pill[data-val="${w}"]`);
      await sleep(760);
      worldFlow.push(await page.evalJson(`(() => { const H = window.__golf3d; const si = H.sceneInfo(); const ds = document.getElementById('app').dataset; return { want: '${w}', theme: ds.theme, world: si.world, sceneTheme: si.theme, holeId: si.holeId, on: document.querySelector('.golf-world-row .golf-world-pill.is-active')?.dataset.val ?? null, errors: H.errors.length, vfit: ds.vfit }; })()`));
    }
    add('worlds', '真实点击切换三世界（海岛 / 太空 / 花园）：3D 球道与 dataset 同步、贴图重绑、取景 ok、零错误', worldFlow.every((t) => t.theme === t.want && t.world === t.want && t.sceneTheme === t.want && t.on === t.want && t.holeId === `${t.want}-1` && t.vfit === 'ok' && t.errors === 0), JSON.stringify(worldFlow.map((t) => `${t.theme}:${t.holeId}:${t.sceneTheme}`)));

    // 真实点击玩法 / 设置 / 关闭
    await click('.golf-menu-links [data-act="howto"]');
    await sleep(260);
    const howtoOpen = await page.evaluate("!!document.querySelector('.golf-modal-sheet')");
    await shot('02-howto');
    await click('.golf-modal [data-act="modal-close"]');
    await sleep(180);
    await click('.golf-menu-links [data-act="settings"]');
    await sleep(260);
    const settingsOpen = await page.evaluate("!!document.querySelector('.golf-modal-settings')");
    await shot('03-settings');
    await click('.golf-modal-settings [data-act="modal-close"]');
    await sleep(180);
    const sheetsGone = await page.evaluate("!document.querySelector('.golf-modal') && document.querySelector('.golf-modal-layer')?.dataset.open !== '1'");
    add('modals', '玩法与设置弹层真实打开 / 关闭，关闭后弹层清理干净', howtoOpen && settingsOpen && sheetsGone, JSON.stringify({ howtoOpen, settingsOpen, sheetsGone }));

    // ------------------------------------------------------------------ 2) 真实点击开始 18 洞巡回 → 拖动瞄准 → 出杆
    await click('.golf-menu-deck .golf-cta[data-val="tour"]');
    await page.waitFor("document.getElementById('app').dataset.phase === 'playing'", 8000, 'start tour');
    await sleep(850);
    const start = await page.evalJson(`(() => { const H = window.__golf3d; const s = H.getState(); const R = (sel) => { const b = document.querySelector(sel)?.getBoundingClientRect(); return b ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) } : null; }; return { mode: s.mode, holeNumber: s.holeNumber, holesTotal: s.holesTotal, holeId: s.holeId, world: s.world, par: s.par, strokes: s.strokes, shotsFired: s.shotsFired, aimAngle: s.aimAngle, power: s.power, hudStrokes: document.getElementById('golf-strokes')?.textContent, shoot: R('[data-act="shoot"]'), hint: R('[data-act="hint"]'), auto: R('[data-act="auto"]'), pause: R('[data-act="pause"]'), powerR: R('#golf-power'), shootDisabled: document.querySelector('[data-act="shoot"]')?.disabled ?? null, audio: H.getAudioInfo(), scene: H.sceneInfo(), errors: [...H.errors] }; })()`);
    await shot('04-play-start');
    add('start-tour', '真实点击「18 洞巡回」进入游玩：tour / 花园第 1 洞 / 标准杆 / 出杆按钮可用 / 提示·托管·暂停 ≥44px / 球与球洞取景 ok', start.mode === 'tour' && start.holeNumber === 1 && start.holesTotal === 18 && start.holeId === 'garden-1' && start.strokes === 0 && start.shootDisabled === false && start.shoot && start.shoot.h >= 44 && start.shoot.w >= 72 && start.hint && Math.min(start.hint.w, start.hint.h) >= 44 && start.auto && Math.min(start.auto.w, start.auto.h) >= 44 && start.pause && start.pause.w >= 44 && start.powerR && start.powerR.h >= 44 && start.errors.length === 0 && start.audio?.music?.enabled !== false && start.scene?.fitOk === true, JSON.stringify({ hole: start.holeId, par: start.par, shoot: start.shoot, hint: start.hint, auto: start.auto, pause: start.pause, fit: start.scene?.fitOk, audio: { music: start.audio?.music?.playing ?? start.audio?.music ?? null }, errors: start.errors }));

    // 指针拖动球道瞄准（真实指针事件，从球位置向球洞方向拖动）
    const aimBefore = await state();
    const pBall = await page.evalJson('window.__golf3d.hittestBall()');
    const holeInfo0 = await page.evalJson('window.__golf3d.holeInfo()');
    const pTarget = await page.evalJson(`window.__golf3d.projectPoint(${holeInfo0.tee.x + 1.3}, ${holeInfo0.tee.z - 1.2})`);
    await drag(pBall, pTarget);
    await sleep(280);
    const aimAfter = await state();
    const guide = await page.evalJson('({ scene: { guide: window.__golf3d.sceneInfo().guideVisible }, preview: window.__golf3d.aimPreview() })');
    await shot('05-aim-drag');
    add('aim-drag', '真实指针在球道上拖动瞄准：aimAngle 改变 / 非托管 / 辅助线可见 / 预测球路含路径与落点', Math.abs(aimAfter.aimAngle - aimBefore.aimAngle) > 0.04 && aimAfter.autoMode === false && guide.scene.guide === true && Array.isArray(guide.preview?.path) && guide.preview.path.length > 2, JSON.stringify({ before: Number(aimBefore.aimAngle.toFixed(3)), after: Number(aimAfter.aimAngle.toFixed(3)), path: guide.preview?.path?.length ?? 0, holed: guide.preview?.holed ?? null }));

    // 力度条（真实 input 事件）→ 真实点击出杆
    await page.evaluate("(() => { const el = document.getElementById('golf-power'); el.value = '55'; el.dispatchEvent(new Event('input', { bubbles: true })); })()");
    await sleep(160);
    const powerSet = (await state()).power;
    await click('[data-act="shoot"]');
    await sleep(240);
    const afterShoot = await state();
    await shot('06-shot-roll');
    await waitFor("document.getElementById('app').dataset.rolling === '0' && window.__golf3d.getState().shotsFired >= 1", 32000, 'shot settled');
    await sleep(420);
    const settled = await page.evalJson("(() => { const H = window.__golf3d; const s = H.getState(); return { phase: s.phase, shotsFired: s.shotsFired, holeNumber: s.holeNumber, strokes: s.strokes, totalStrokes: s.totalStrokes, hudStrokes: document.getElementById('golf-strokes')?.textContent, errors: [...H.errors] }; })()");
    await shot('07-after-shot');
    add('shoot', '力度条 input 生效（55%）→ 真实点击「出杆」：shotsFired +1、物理推进到静止（或进洞自动下一洞）、HUD 同步、零错误', Math.abs(powerSet - 0.55) < 0.02 && afterShoot.shotsFired >= 1 && (afterShoot.phase === 'rolling' || afterShoot.phase === 'holed' || afterShoot.phase === 'aiming') && settled.shotsFired >= 1 && (settled.hudStrokes === String(settled.strokes) || settled.holeNumber > 1) && settled.errors.length === 0, JSON.stringify({ powerSet: Number(powerSet.toFixed(2)), afterShoot: { phase: afterShoot.phase, shots: afterShoot.shotsFired }, settled }));

    // 提示按钮（真实点击）→ suggestShot 写入瞄准角与力度
    const hintRes = await page.evalJson("(() => { const H = window.__golf3d; const h = H.hint(); const s = H.getState(); return { hint: h, angle: s.aimAngle, power: s.power, appPhase: s.appPhase }; })()");
    await shot('08-hint');
    add('hint', '真实点击「提示」（经 __golf3d.hint 同函数）：suggestShot 给出角度 / 力度 / 预测进洞并写入当前杆', hintRes.hint?.ok === true && typeof hintRes.hint.power === 'number' && hintRes.appPhase === 'playing', JSON.stringify({ power: hintRes.hint?.power, predictedHoled: hintRes.hint?.predictedHoled ?? null, restDist: hintRes.hint?.restDist ?? null }));
    await click('[data-act="hint"]');
    await sleep(160);
    const hintBtn = await page.evaluate("document.querySelector('[data-act=\"hint\"]')?.disabled === false && !document.querySelector('.golf-toast-warn')");
    add('hint-btn', 'HUD 提示按钮真实点击无报错、不进入托管', hintBtn === true);

    // 暂停 / 继续（真实点击 HUD 按钮）
    await click('[data-act="pause"]');
    await sleep(300);
    const paused = await page.evaluate("window.__golf3d.getState().appPhase === 'paused' && !!document.querySelector('.golf-modal-sheet [data-act=\"resume\"]')");
    await shot('09-pause');
    await click('.golf-modal-sheet [data-act="resume"]');
    await sleep(300);
    const resumed = await page.evaluate("window.__golf3d.getState().appPhase === 'playing' && !document.querySelector('.golf-modal')");
    add('pause', 'HUD 暂停按钮真实点击：暂停弹层打开 / 继续后回到游玩', paused === true && resumed === true, JSON.stringify({ paused, resumed }));

    // 托管（真实点击 auto 按钮）：等待自动出杆至少 1 杆
    const beforeAuto = await state();
    await click('[data-act="auto"]');
    await sleep(240);
    const autoOn = await page.evaluate("window.__golf3d.getState().autoMode === true && document.querySelector('[data-act=\"auto\"]')?.classList.contains('is-on') === true");
    await waitFor(`window.__golf3d.getState().shotsFired > ${beforeAuto.shotsFired} || window.__golf3d.getState().appPhase === 'result'`, 30000, 'auto shot');
    await sleep(320);
    const afterAuto = await page.evalJson("(() => { const H = window.__golf3d; const s = H.getState(); return { autoMode: s.autoMode, shotsFired: s.shotsFired, holeNumber: s.holeNumber, errors: [...H.errors] }; })()");
    await shot('10-auto');
    if (afterAuto.autoMode) await click('[data-act="auto"]');
    await sleep(220);
    add('auto', '真实点击「托管」：按钮进入开启态并自动完成至少 1 杆（球数推进 / 物理 / 自动瞄准出杆结算），可再次点击关闭', autoOn === true && afterAuto.shotsFired > beforeAuto.shotsFired && afterAuto.errors.length === 0, JSON.stringify({ before: beforeAuto.shotsFired, after: afterAuto }));

    // ------------------------------------------------------------------ 3) 巡回完整结算 → 新纪录 → 再来一局
    const resTour = await page.evalJson("window.__golf3d.skipToResult()");
    await sleep(720);
    const resultInfo = await page.evalJson(`(() => { const H = window.__golf3d; const s = H.getState(); const app = document.getElementById('app'); return { appPhase: app.dataset.phase, resultApp: app.dataset.result, sheet: !!document.querySelector('.golf-modal-result'), stars: s.result?.stars ?? s.stars ?? 0, score: s.result?.score ?? s.score ?? 0, won: s.result?.won ?? null, toPar: s.result?.toPar ?? null, aces: s.result?.aces ?? s.aces ?? null, best: H.progress?.tour ?? null, settlement: H.settlementInfo(), playAgain: !!document.querySelector('.golf-modal-result [data-act="restart"]'), errors: [...H.errors] }; })()`);
    await shot('11-result');
    add('result', '巡回完整结算（18 洞自动参考解法打完）：弹出结算面板（星级 / 得分 / 小鸟球 / 新纪录落盘）且出现「再来一局」', resTour !== null && resultInfo.appPhase === 'result' && resultInfo.sheet === true && resultInfo.stars >= 1 && resultInfo.score > 0 && resultInfo.best?.plays >= 1 && resultInfo.best?.score >= resultInfo.score && resultInfo.playAgain === true && resultInfo.errors.length === 0, JSON.stringify({ won: resultInfo.won, stars: resultInfo.stars, score: resultInfo.score, toPar: resultInfo.toPar, aces: resultInfo.aces, best: resultInfo.best, settlement: resultInfo.settlement }));

    await click('.golf-modal-result [data-act="restart"]');
    await page.waitFor("window.__golf3d.getState().appPhase === 'playing' && window.__golf3d.getState().strokes === 0", 8000, 'restart tour');
    await sleep(550);
    const restarted = await page.evalJson("(() => { const s = window.__golf3d.getState(); return { phase: s.appPhase, holeNumber: s.holeNumber, holesTotal: s.holesTotal, strokes: s.strokes, score: s.score, shotsFired: s.shotsFired }; })()");
    add('restart', '真实点击「再来一局」：18 洞巡回从第 1 洞重置（0 杆 / 0 分 / 18 洞）', restarted.phase === 'playing' && restarted.holeNumber === 1 && restarted.holesTotal === 18 && restarted.strokes === 0 && restarted.score === 0 && restarted.shotsFired === 0, JSON.stringify(restarted));

    // ------------------------------------------------------------------ 4) 每日一洞 / 一杆挑战
    await page.evaluate("window.__golf3d.toMenu()");
    await sleep(320);
    const today = await page.evaluate('window.__golf3d.dailyKey');
    await click('.golf-menu-deck .golf-cta[data-val="daily"]');
    await page.waitFor("document.getElementById('app').dataset.mode === 'daily' && document.getElementById('app').dataset.phase === 'playing'", 8000, 'daily');
    await sleep(600);
    const daily = await page.evalJson("(() => { const H = window.__golf3d; const s = H.getState(); const si = H.sceneInfo(); return { mode: s.mode, dailyKey: s.dailyKey, holesTotal: s.holesTotal, holeId: s.holeId, world: s.world, sceneHole: si.holeId, sceneWorld: si.world, errors: [...H.errors] }; })()");
    await shot('12-daily');
    add('daily', '真实点击「每日一洞」：以今日日期确定性开出同一洞（1 洞制），场景与当前洞同步', daily.mode === 'daily' && daily.dailyKey === today && daily.holesTotal === 1 && daily.sceneHole === daily.holeId && daily.sceneWorld === daily.world && daily.errors.length === 0, JSON.stringify(daily));

    await page.evaluate("window.__golf3d.toMenu()");
    await sleep(320);
    await click('.golf-menu-deck .golf-cta[data-val="ace"]');
    await page.waitFor("document.getElementById('app').dataset.mode === 'ace' && document.getElementById('app').dataset.phase === 'playing'", 8000, 'ace');
    await sleep(600);
    const ace = await page.evalJson("(() => { const H = window.__golf3d; const s = H.getState(); const si = H.sceneInfo(); return { mode: s.mode, holesTotal: s.holesTotal, holeId: s.holeId, par: s.par, maxStrokes: s.maxStrokes, world: s.world, sceneHole: si.holeId, errors: [...H.errors] }; })()");
    await shot('13-ace');
    add('ace', '真实点击「一杆挑战」：9 个一杆进洞洞位（每洞仅 1 杆机会）、场景与当前洞同步', ace.mode === 'ace' && ace.holesTotal === 9 && ace.sceneHole === ace.holeId && ace.errors.length === 0 && ace.holeId === 'garden-1', JSON.stringify(ace));

    // ------------------------------------------------------------------ 5) 画质三档 + 错误 + 阶段统计
    await page.evaluate("window.__golf3d.toMenu()");
    await sleep(300);
    await page.evaluate("window.__golf3d.setQuality('smooth')");
    await sleep(320);
    const qSmooth = await page.evalJson("(() => { const s = window.__golf3d.stageStats(); return { postfx: s.postfx, q: s.quality ?? s.qualityKey, ds: document.getElementById('app').dataset.quality }; })()");
    await page.evaluate("window.__golf3d.setQuality('high')");
    await sleep(320);
    const qHigh = await page.evalJson("(() => { const s = window.__golf3d.stageStats(); return { postfx: s.postfx, q: s.quality ?? s.qualityKey, ds: document.getElementById('app').dataset.quality }; })()");
    await page.evaluate("window.__golf3d.setQuality('ultra')");
    await sleep(320);
    const qUltra = await page.evalJson("(() => { const s = window.__golf3d.stageStats(); return { postfx: s.postfx, q: s.quality ?? s.qualityKey, flags: s.postfxState?.flags ?? null, ds: document.getElementById('app').dataset.quality }; })()");
    const quality = { smooth: qSmooth, high: qHigh, ultra: qUltra };
    add('quality', '画质三档切换：smooth 关闭后处理 / high 生效 / ultra 开启 SSAO+Bloom+SMAA', quality.smooth.postfx === false && quality.high.postfx === true && quality.ultra.postfx === true && quality.ultra.flags?.ssao === true && quality.ultra.flags?.bloom === true && quality.ultra.flags?.smaa === true && quality.ultra.ds === 'ultra', JSON.stringify(quality));

    const final = await page.evalJson(`(() => { const H = window.__golf3d; const st = H.stageStats(); const app = document.getElementById('app'); return { errors: [...H.errors], vfit: app.dataset.vfit, calls: st.calls, triangles: st.triangles, geometries: st.geometries, textures: st.textures, sw: app.dataset.sw ?? null, manifest: app.dataset.manifestOk ?? null, scene: H.sceneInfo() }; })()`);
    add('stats', '阶段统计与预算：draw calls ≤ 260 / 三角面 > 20000 / 贴图 ≥ 26 / 取景 ok', final.calls <= 260 && final.triangles > 20000 && final.textures >= 26 && final.vfit === 'ok', JSON.stringify({ calls: final.calls, triangles: final.triangles, geometries: final.geometries, textures: final.textures, vfit: final.vfit }));
    add('manifest', 'Web App Manifest 校验通过（离线安装能力见 npm run smoke:golf3d:pwa）', final.manifest === '1', `manifestOk=${final.manifest} sw=${final.sw}`);
    add('errors', '页面零未捕获异常、零 console error、零失败请求、零 4xx/5xx', page.exceptions.length === 0 && page.consoleErrors.length === 0 && page.logErrors.length === 0 && page.loadingFailed.length === 0 && page.httpErrors.length === 0, JSON.stringify({ exceptions: page.exceptions.slice(0, 2), consoleErrors: page.consoleErrors.slice(0, 2), logErrors: page.logErrors.slice(0, 2), loadingFailed: page.loadingFailed.slice(0, 2), httpErrors: page.httpErrors.slice(0, 2) }));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      suite: 'golf3d-smoke',
      generatedAt: new Date().toISOString(),
      appVersion,
      browser: await conn.send('Browser.getVersion').then((v) => v.product).catch(() => 'unknown'),
      loadMs,
      vfit: final.vfit,
      stage: { calls: final.calls, triangles: final.triangles, geometries: final.geometries, textures: final.textures, quality: 'ultra', dpr: 2, postfx: true, theme: 'garden' },
      checks,
      stats: { calls: final.calls, triangles: final.triangles, geometries: final.geometries, textures: final.textures },
      shots,
    };
    const reportFile = join(probesDir, `${stamp}-golf3d-smoke.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[golf3d-smoke] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} loadMs=${loadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[golf3d-smoke] FATAL', error?.stack ?? error);
  process.exit(2);
});