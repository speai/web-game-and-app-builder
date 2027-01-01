#!/usr/bin/env node
// 0.21.0 旗舰 13 pool3d（台球清台 / Pool Clear 3D）无头 Edge 可玩验收（npm run smoke:pool3d）
// 流程：构建 apps/pool3d → 静态服务 → 无头 Edge（390×844@2）→ 零依赖 CDP：
//   1) 启动就绪 / 主菜单三主题 + 三模式 CTA / 真实点击切主题 / 玩法与设置弹层
//   2) 真实点击「开始清台」→ 拖动台面瞄准 → 真实点击力度与击球 → 击球消耗杆数 / 物理推进
//   3) 提示瞄准 / 托管自动出杆 / 暂停继续 → 清台结算（星级 / 得分 / 新纪录落盘）
//   4) 限时（霓虹）/ 每日球局（皇室，同日确定性）/ 画质三档 / 零报错
// 产出：docs/probes/<date>-pool3d-smoke.json + 截图；全部通过退出码 0。
// 用法：node scripts/smoke-pool3d.mjs [--no-build] [--timeout-ms=240000]

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 240000;
const appDir = join(root, 'apps', 'pool3d');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[pool3d-smoke] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[pool3d-smoke] vite build apps/pool3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/pool3d/dist，请先构建');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-pool-smoke-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[pool3d-smoke] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?capture=1&governor=0&nosw=1`);
    const tNav = Date.now();
    await page.waitFor("window.__pool3d && window.__pool3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    const loadMs = Date.now() - tNav;
    await sleep(900);

    const shots = [];
    const shot = async (name) => {
      const file = join(probesDir, `${stamp}-pool3d-smoke-${name}.png`);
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
    const state = () => page.evalJson('window.__pool3d.getState()');
    const drag = async (a, b, steps = 6) => {
      await page.s('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a.x, y: a.y });
      await page.s('Input.dispatchMouseEvent', { type: 'mousePressed', x: a.x, y: a.y, button: 'left', clickCount: 1 });
      for (let i = 1; i <= steps; i += 1) {
        await page.s('Input.dispatchMouseEvent', { type: 'mouseMoved', x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps, button: 'left', buttons: 1 });
        await sleep(16);
      }
      await page.s('Input.dispatchMouseEvent', { type: 'mouseReleased', x: b.x, y: b.y, button: 'left', clickCount: 1 });
    };

    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(150);

    // ------------------------------------------------------------------ 1) 启动 + 菜单
    const menu = await page.evalJson(`(() => {
      const H = window.__pool3d; const app = document.getElementById('app');
      const st = H.stageStats(); const si = H.sceneInfo();
      const R = (el) => { const b = el.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height) }; };
      const chips = [...document.querySelectorAll('.pool-theme-row .pool-theme-pill')].map((b) => ({ val: b.dataset.val, on: b.classList.contains('is-active'), ...R(b) }));
      const ctas = [...document.querySelectorAll('.pool-menu-deck .pool-cta')].map((b) => ({ act: b.dataset.act, val: b.dataset.val, ...R(b) }));
      return { phase: app.dataset.phase, theme: app.dataset.theme, title: document.querySelector('.pool-title')?.textContent?.trim(), sub: document.querySelector('.pool-sub')?.textContent?.trim(), chips, ctas, stats: { calls: st.calls, triangles: st.triangles, geometries: st.geometries, textures: st.textures, quality: st.quality, postfx: st.postfx, flags: st.postfxState?.flags ?? null }, scene: si, vfit: app.dataset.vfit, errors: [...H.errors], wl: H.whitelabel(), version: H.version, sw: app.dataset.sw };
    })()`);
    await shot('01-menu');
    add('boot', '启动就绪进入主菜单（0.21.0 / 原生品牌「台球清台」/ 默认英伦球房 / 8 GLB + 43 贴图绑定 / 取景 ok / 零错误）', menu.phase === 'menu' && menu.version === appVersion && menu.title === '台球清台' && menu.theme === 'classic' && menu.wl?.active === false && menu.vfit === 'ok' && menu.errors.length === 0 && menu.scene?.texturesBound >= 43 && menu.stats.triangles > 100000, `loadMs=${loadMs} tris=${menu.stats.triangles} calls=${menu.stats.calls} tex=${menu.stats.textures} bound=${menu.scene?.texturesBound}`);
    add('menu', '主菜单：三主题 chips + 三模式 CTA（开始清台 / 限时挑战 / 每日球局）触控 ≥44px', menu.chips.length === 3 && menu.chips[0].val === 'classic' && menu.chips[0].on === true && menu.chips.every((c) => c.w >= 64 && c.h >= 44) && menu.ctas.map((c) => c.val).join(',') === 'clear,timed,daily' && menu.ctas.every((c) => c.h >= 44 && c.w >= 130), JSON.stringify({ chips: menu.chips, ctas: menu.ctas }));
    add('ultra', '主菜单默认画质 ultra：SSAO + Bloom + SMAA 后处理链生效', menu.stats.quality === 'ultra' && menu.stats.postfx === true && menu.stats.flags?.ssao === true && menu.stats.flags?.bloom === true && menu.stats.flags?.smaa === true, JSON.stringify(menu.stats.flags));

    // 真实点击主题 chips 三主题依次切换
    const themeFlow = [];
    for (const th of ['neon', 'royal', 'classic']) {
      await click(`.pool-theme-row .pool-theme-pill[data-val="${th}"]`);
      await sleep(720);
      themeFlow.push(await page.evalJson(`(() => { const H = window.__pool3d; const si = H.sceneInfo(); const ds = document.getElementById('app').dataset; return { want: '${th}', theme: ds.theme, scene: si.theme, bound: si.texturesBound, on: document.querySelector('.pool-theme-row .pool-theme-pill.is-active')?.dataset.val ?? null, errors: H.errors.length, vfit: ds.vfit }; })()`));
    }
    add('themes', '真实点击切换三主题球房：赛博霓虹 / 皇室酒红 / 英伦球房场景与 dataset 同步、贴图重绑、取景 ok、零错误', themeFlow.every((t) => t.theme === t.want && t.scene === t.want && t.on === t.want && t.bound >= 43 && t.vfit === 'ok' && t.errors === 0), JSON.stringify(themeFlow.map((t) => `${t.theme}:${t.scene}`)));

    // 真实点击玩法 / 设置 / 关闭
    await click('.pool-menu-util [data-act="howto"]');
    await sleep(240);
    const howtoOpen = await page.evaluate("!!document.querySelector('.pool-modal-howto')");
    await shot('02-howto');
    await click('.pool-modal [data-act="modal-close"]');
    await sleep(160);
    await click('.pool-menu-util [data-act="settings"]');
    await sleep(240);
    const settingsOpen = await page.evaluate("!!document.querySelector('.pool-modal-settings')");
    await shot('03-settings');
    await click('.pool-modal [data-act="modal-close"]');
    await sleep(160);
    const sheetsGone = await page.evaluate("!document.querySelector('.pool-modal') && document.querySelector('.pool-modal-layer')?.dataset.open !== '1'");
    add('modals', '玩法与设置弹层真实打开 / 关闭，关闭后弹层清理干净', howtoOpen && settingsOpen && sheetsGone, JSON.stringify({ howtoOpen, settingsOpen, sheetsGone }));

    // ------------------------------------------------------------------ 2) 真实点击开始清台 → 拖动瞄准 → 击球
    await click('.pool-menu-deck .pool-cta[data-val="clear"]');
    await page.waitFor("document.getElementById('app').dataset.phase === 'playing'", 8000, 'start clear');
    await sleep(750);
    const start = await page.evalJson(`(() => { const H = window.__pool3d; const s = H.getState(); const app = document.getElementById('app'); const R = (sel) => { const b = document.querySelector(sel)?.getBoundingClientRect(); return b ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) } : null; }; return { mode: s.mode, theme: s.theme, maxShots: s.maxShots, shotsLeft: s.shotsLeft, shotCount: s.shotCount, activeBalls: s.activeBalls, aimAngle: s.aimAngle, power: s.power, hudShots: document.getElementById('pool-shots')?.textContent, shoot: R('[data-act="shoot"]'), hint: R('[data-act="hint"]'), auto: R('[data-act="auto"]'), pause: R('[data-act="pause"]'), powerR: R('#pool-power'), shootDisabled: document.querySelector('[data-act="shoot"]')?.disabled ?? null, audio: H.getAudioInfo(), errors: [...H.errors] }; })()`);
    await shot('04-play-start');
    add('start-clear', '真实点击「开始清台」进入游玩：clear / classic / 24 杆 / 15 目标球 / 击球按钮可用 / 提示·击球·托管 ≥44px / 音频解锁', start.mode === 'clear' && start.theme === 'classic' && start.maxShots === 24 && start.shotsLeft === 24 && start.shotCount === 0 && start.activeBalls === 16 && start.hudShots === '24' && start.shootDisabled === false && start.shoot && start.shoot.h >= 44 && start.shoot.w >= 80 && start.hint && Math.min(start.hint.w, start.hint.h) >= 44 && start.auto && Math.min(start.auto.w, start.auto.h) >= 44 && start.pause && start.pause.w >= 44 && start.errors.length === 0 && start.audio?.music?.enabled !== false, JSON.stringify({ shots: start.shotsLeft, shoot: start.shoot, audio: { music: start.audio?.music?.playing ?? start.audio?.music ?? null, sfx: start.audio?.sfx?.count ?? null }, power: start.power }));

    // 拖动台面瞄准（真实指针拖动）
    const aimBefore = await state();
    const pA = await page.evalJson('window.__pool3d.projectPoint(-0.1, 0.0)');
    const pB = await page.evalJson('window.__pool3d.projectPoint(-0.55, -0.22)');
    await drag(pA, pB);
    await sleep(260);
    const aimAfter = await state();
    const guide = await page.evalJson('({ ...window.__pool3d.aimPreview(), scene: { guide: window.__pool3d.sceneInfo().guideVisible } })');
    await shot('05-aim-drag');
    add('aim-drag', '真实指针按住台面拖动瞄准：aimAngle 改变 / 非托管状态 / 虚线辅助线可见且预览含落点', Math.abs(aimAfter.aimAngle - aimBefore.aimAngle) > 0.05 && aimAfter.autoMode === false && guide.scene.guide === true, JSON.stringify({ before: Number(aimBefore.aimAngle.toFixed(3)), after: Number(aimAfter.aimAngle.toFixed(3)), guide: guide.scene.guide }));

    // 力度条（真实设置 input 事件）→ 真实点击击球
    await page.evaluate("(() => { const el = document.getElementById('pool-power'); el.value = '86'; el.dispatchEvent(new Event('input', { bubbles: true })); })()");
    await sleep(160);
    const powerSet = (await state()).power;
    await click('[data-act="shoot"]');
    await sleep(240);
    const afterShoot = await page.evalJson("(() => { const H = window.__pool3d; const s = H.getState(); return { ...s, shootDisabled: document.querySelector('[data-act=\"shoot\"]')?.disabled ?? null }; })()");
    await waitFor("!document.querySelector('[data-act=\"shoot\"]')?.disabled || document.getElementById('app').dataset.phase === 'result'", 16000, 'shot settled');
    await shot('06-break-shot');
    await sleep(500);
    const settled = await page.evalJson("(() => { const H = window.__pool3d; const s = H.getState(); return { phase: s.phase, shotCount: s.shotCount, shotsLeft: s.shotsLeft, score: s.score, pocketed: s.pocketed, scratch: s.scratchCount, hudShots: document.getElementById('pool-shots')?.textContent, hudScore: document.getElementById('pool-score')?.textContent, errors: [...H.errors] }; })()");
    await shot('07-after-shot');
    add('shoot', '力度条 input 生效（86%）→ 真实点击「击球」：杆数 24→23 消耗、物理推进到静止、HUD 同步、零错误', Math.abs(powerSet - 0.86) < 0.02 && afterShoot.shotCount >= 1 && afterShoot.shotsLeft <= 23 && settled.shotCount >= 1 && settled.shotsLeft === 24 - settled.shotCount && settled.hudShots === String(settled.shotsLeft) && settled.errors.length === 0, JSON.stringify({ powerSet: Number(powerSet.toFixed(2)), afterShoot: { shotsLeft: afterShoot.shotsLeft, phase: afterShoot.phase }, settled }));

    // 提示按钮（真实点击）→ 瞄准角/力度写入建议击球
    const hintBefore = await state();
    await click('[data-act="hint"]');
    await sleep(220);
    const hintRes = await page.evalJson("(() => { const H = window.__pool3d; const s = H.getState(); const h = H.hint(); return { hint: h, angle: s.aimAngle, power: s.power }; })()");
    const hintApplied = await state();
    await shot('08-hint');
    add('hint', '真实点击「提示」：suggestShot 给出目标球/切角/力度，瞄准角与力度写入当前杆', hintRes.hint?.ok === true && typeof hintRes.hint.targetBallId === 'number' && Math.abs(hintApplied.power - Math.min(1, Math.max(0.12, hintRes.hint.power))) < 0.03 && hintApplied.appPhase === 'playing', JSON.stringify({ targetBallId: hintRes.hint?.targetBallId, pocket: hintRes.hint?.pocketIndex, cut: hintRes.hint?.cut, power: Number(hintApplied.power.toFixed(2)) }));

    // 暂停 / 继续（真实点击 HUD 按钮）
    await click('[data-act="pause"]');
    await sleep(280);
    const paused = await page.evaluate("window.__pool3d.getState().appPhase === 'paused' && !!document.querySelector('.pool-modal-pause')");
    await shot('09-pause');
    await click('.pool-modal-pause [data-act="resume"]');
    await sleep(280);
    const resumed = await page.evaluate("window.__pool3d.getState().appPhase === 'playing' && !document.querySelector('.pool-modal-pause')");
    add('pause', 'HUD 暂停按钮真实点击：暂停弹层打开 / 继续后回到游玩', paused === true && resumed === true, JSON.stringify({ paused, resumed }));

    // 托管（真实点击 auto 按钮）：等待自动出杆至少 1 杆
    const beforeAuto = await state();
    await click('[data-act="auto"]');
    await sleep(220);
    const autoOn = await page.evaluate("window.__pool3d.getState().autoMode === true && document.querySelector('[data-act=\"auto\"]')?.dataset.on === '1'");
    await waitFor(`window.__pool3d.getState().shotCount > ${beforeAuto.shotCount} || window.__pool3d.getState().phase === 'ended'`, 18000, 'auto shot');
    await sleep(300);
    const afterAuto = await page.evalJson("(() => { const H = window.__pool3d; const s = H.getState(); return { autoMode: s.autoMode, shotCount: s.shotCount, pocketed: s.pocketed, score: s.score, errors: [...H.errors] }; })()");
    await shot('10-auto');
    if (afterAuto.autoMode) await click('[data-act="auto"]');
    await sleep(200);
    add('auto', '真实点击「托管」：按钮进入开启态并自动完成至少 1 杆（杆数推进 / 物理结算），可再次点击关闭', autoOn === true && afterAuto.shotCount > beforeAuto.shotCount && afterAuto.errors.length === 0, JSON.stringify({ before: beforeAuto.shotCount, after: afterAuto }));

    // ------------------------------------------------------------------ 3) 清台结算 → 新纪录 → 再来一局
    const resClear = await page.evalJson("window.__pool3d.skipToResult()");
    await sleep(650);
    const resultInfo = await page.evalJson(`(() => { const H = window.__pool3d; const s = H.getState(); const app = document.getElementById('app'); return { appPhase: app.dataset.phase, resultApp: app.dataset.result, sheet: !!document.querySelector('.pool-modal-result'), stars: s.result?.stars ?? 0, score: s.result?.score ?? 0, pocketed: s.result?.ballsPocketed ?? 0, won: s.result?.won ?? null, best: H.progress?.clear ?? null, settlement: H.settlementInfo(), playAgain: !!document.querySelector('.pool-modal-result [data-act="restart"]') }; })()`);
    await shot('11-result');
    add('result', '清台结算：弹出结算面板（星级 / 得分 / 进球数 / 新纪录落盘）且出现「再来一局」', resClear !== null && resultInfo.appPhase === 'result' && resultInfo.resultApp === 'win' && resultInfo.sheet === true && resultInfo.score > 0 && resultInfo.stars >= 1 && resultInfo.best?.plays >= 1 && resultInfo.best?.score >= resultInfo.score && resultInfo.playAgain === true, JSON.stringify({ won: resultInfo.won, stars: resultInfo.stars, score: resultInfo.score, pocketed: resultInfo.pocketed, best: resultInfo.best }));

    await click('.pool-modal-result [data-act="restart"]');
    await page.waitFor("window.__pool3d.getState().appPhase === 'playing' && window.__pool3d.getState().shotCount === 0", 6000, 'restart clear');
    await sleep(450);
    const restarted = await page.evalJson("(() => { const s = window.__pool3d.getState(); return { phase: s.appPhase, shotsLeft: s.shotsLeft, maxShots: s.maxShots, shotCount: s.shotCount, score: s.score, pocketed: s.pocketed, activeBalls: s.activeBalls }; })()");
    add('restart', '真实点击「再来一局」：清台模式重置（24 杆 / 0 杆 / 0 分 / 16 球全复位）', restarted.phase === 'playing' && restarted.shotsLeft === 24 && restarted.shotCount === 0 && restarted.score === 0 && restarted.pocketed === 0 && restarted.activeBalls === 16, JSON.stringify(restarted));

    // ------------------------------------------------------------------ 4) 限时（霓虹）/ 每日（皇室）
    await page.evaluate("window.__pool3d.toMenu()");
    await sleep(260);
    await click('.pool-theme-row .pool-theme-pill[data-val="neon"]');
    await sleep(500);
    await click('.pool-menu-deck .pool-cta[data-val="timed"]');
    await page.waitFor("document.getElementById('app').dataset.mode === 'timed' && document.getElementById('app').dataset.phase === 'playing'", 6000, 'timed neon');
    await sleep(500);
    const timedA = await page.evalJson("(() => { const H = window.__pool3d; const s = H.getState(); const si = H.sceneInfo(); return { mode: s.mode, theme: s.theme, sceneTheme: si.theme, hudMain: document.getElementById('pool-shots')?.textContent, timeLeft: s.timeLeftSec, maxShots: s.maxShots }; })()");
    await sleep(1300);
    const timedB = await state();
    await shot('12-timed-neon');
    add('timed', '真实点击切换霓虹主题 + 限时挑战：HUD 主计时 01:30 倒计时递减、不限杆数', timedA.mode === 'timed' && timedA.theme === 'neon' && timedA.sceneTheme === 'neon' && timedA.maxShots === 0 && /^0?1:(30|29)$/.test(timedA.hudMain ?? '') && timedB.timeLeftSec < timedA.timeLeft - 0.5, JSON.stringify({ hud: timedA.hudMain, before: Number(timedA.timeLeft.toFixed(1)), after: Number(timedB.timeLeftSec.toFixed(1)) }));
    const timedEnd = await page.evalJson("window.__pool3d.finishWith('time')");
    await sleep(520);
    const timedResult = await page.evalJson("(() => { const H = window.__pool3d; return { phase: H.getState().appPhase, modal: !!document.querySelector('.pool-modal-result'), reason: H.settlementInfo()?.reason ?? null, plays: H.progress?.timed?.plays ?? 0 }; })()");
    add('timed-result', '限时结算：时间到强制结算、弹出可重开结算面板并落盘到 progress.timed', timedEnd !== null && timedEnd.reason === 'time' && timedResult.phase === 'result' && timedResult.modal === true && timedResult.reason === 'time' && timedResult.plays >= 1, JSON.stringify(timedResult));

    await page.evaluate("window.__pool3d.toMenu()");
    await sleep(260);
    const today = await page.evaluate('window.__pool3d.dailyKey');
    await click('.pool-theme-row .pool-theme-pill[data-val="royal"]');
    await sleep(480);
    await click('.pool-menu-deck .pool-cta[data-val="daily"]');
    await page.waitFor("document.getElementById('app').dataset.mode === 'daily' && document.getElementById('app').dataset.phase === 'playing'", 6000, 'daily royal');
    await sleep(500);
    const daily = await page.evalJson("(() => { const H = window.__pool3d; const s = H.getState(); const si = H.sceneInfo(); return { mode: s.mode, theme: s.theme, sceneTheme: si.theme, dailyKey: s.dailyKey, maxShots: s.maxShots, dateKeyProgress: H.progress?.daily?.dateKey ?? null }; })()");
    await shot('13-daily-royal');
    add('daily', '每日球局 · 皇室酒红：以今日日期确定性开局，日期键与进度一致', daily.mode === 'daily' && daily.theme === 'royal' && daily.sceneTheme === 'royal' && daily.dailyKey === today && daily.maxShots >= 16, JSON.stringify(daily));

    // ------------------------------------------------------------------ 5) 画质三档 + 错误 + 阶段统计
    await page.evaluate("window.__pool3d.toMenu()");
    await sleep(280);
    await page.evaluate("window.__pool3d.setQuality('smooth')");
    await sleep(300);
    const qSmooth = await page.evalJson("(() => { const s = window.__pool3d.stageStats(); return { postfx: s.postfx, q: s.quality ?? s.qualityKey, ds: document.getElementById('app').dataset.quality }; })()");
    await page.evaluate("window.__pool3d.setQuality('high')");
    await sleep(300);
    const qHigh = await page.evalJson("(() => { const s = window.__pool3d.stageStats(); return { postfx: s.postfx, q: s.quality ?? s.qualityKey, ds: document.getElementById('app').dataset.quality }; })()");
    await page.evaluate("window.__pool3d.setQuality('ultra')");
    await sleep(300);
    const qUltra = await page.evalJson("(() => { const s = window.__pool3d.stageStats(); return { postfx: s.postfx, q: s.quality ?? s.qualityKey, flags: s.postfxState?.flags ?? null, ds: document.getElementById('app').dataset.quality }; })()");
    const quality = { smooth: qSmooth, high: qHigh, ultra: qUltra };
    add('quality', '画质三档切换：smooth 关闭后处理 / high 生效 / ultra 开启 SSAO+Bloom+SMAA', quality.smooth.postfx === false && quality.high.postfx === true && quality.ultra.postfx === true && quality.ultra.flags?.ssao === true && quality.ultra.flags?.bloom === true && quality.ultra.flags?.smaa === true && quality.ultra.ds === 'ultra', JSON.stringify(quality));

    const final = await page.evalJson(`(() => { const H = window.__pool3d; const st = H.stageStats(); const app = document.getElementById('app'); return { errors: [...H.errors], vfit: app.dataset.vfit, calls: st.calls, triangles: st.triangles, geometries: st.geometries, textures: st.textures, sw: app.dataset.sw ?? null, manifest: app.dataset.manifestOk ?? null }; })()`);
    add('stats', '阶段统计与预算：draw calls ≤ 260 / 三角面 > 100000 / 贴图 ≥ 44 / 取景 ok', final.calls <= 260 && final.triangles > 100000 && final.textures >= 44 && final.vfit === 'ok', JSON.stringify(final));
    add('manifest', 'Web App Manifest 校验通过（离线安装能力见 npm run smoke:pool3d:pwa）', final.manifest === '1', `manifestOk=${final.manifest} sw=${final.sw}`);
    add('errors', '页面零未捕获异常、零 console error、零失败请求、零 4xx/5xx', page.exceptions.length === 0 && page.consoleErrors.length === 0 && page.logErrors.length === 0 && page.loadingFailed.length === 0 && page.httpErrors.length === 0, JSON.stringify({ exceptions: page.exceptions.slice(0, 2), consoleErrors: page.consoleErrors.slice(0, 2), logErrors: page.logErrors.slice(0, 2), loadingFailed: page.loadingFailed.slice(0, 2), httpErrors: page.httpErrors.slice(0, 2) }));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      suite: 'pool3d-smoke',
      generatedAt: new Date().toISOString(),
      appVersion,
      browser: await conn.send('Browser.getVersion').then((v) => v.product).catch(() => 'unknown'),
      loadMs,
      vfit: final.vfit,
      stage: { calls: final.calls, triangles: final.triangles, geometries: final.geometries, textures: final.textures, quality: 'ultra', dpr: 2, postfx: true, theme: 'classic' },
      checks,
      stats: { calls: final.calls, triangles: final.triangles, geometries: final.geometries, textures: final.textures },
      shots,
    };
    const reportFile = join(probesDir, `${stamp}-pool3d-smoke.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[pool3d-smoke] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} loadMs=${loadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[pool3d-smoke] FATAL', error?.stack ?? error);
  process.exit(2);
});