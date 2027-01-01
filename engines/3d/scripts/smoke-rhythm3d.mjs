#!/usr/bin/env node
// 0.23.0 旗舰 15 rhythm3d（立体音轨 / Beat Lane）无头 Edge 可玩验收（npm run smoke:rhythm3d）
// 流程：构建 apps/rhythm3d → 静态服务 → 无头 Edge（390×844@2）→ 零依赖 CDP：
//   1) 启动就绪 / 主菜单三模式 + 三曲目卡 + 顶部三按钮 / 画质 ultra 后处理链
//   2) 真实点击曲目卡切换三舞台主题（霓虹夜店 / 复古赛博 / 星门）
//   3) 玩法与设置弹层：真实点击改速度 / 判定 → 关闭重开验证已持久化 → 重置默认
//   4) 真实点击「开始演奏」→ 倒计时 → 自动进入演奏 → 真实 Pointer 点轨道 / 键盘打轨 / Esc 暂停恢复
//   5) 托管连击计分：HUD 数字 / dataset 同步 / 取景 vfit=ok
//   6) 真实点击暂停按钮 → 暂停弹层 → 继续
//   7) 完整结算：S+ / 三星 / 新纪录徽标 / 进度落盘 → 再来一次（第二次不重复新纪录）→ 下一首（赛博漂移）→ 返回菜单
//   8) 每日曲目（今日确定性谱面）/ 无尽冲分（90 秒）真实点击开玩并结算
//   9) 画质三档（smooth / high / auto→ultra）/ 语言切换 → 零报错
// 产出：docs/probes/<date>-rhythm3d-smoke.json + 截图；全部通过退出码 0。
// 用法：node scripts/smoke-rhythm3d.mjs [--no-build] [--timeout-ms=300000]

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 300000;
const appDir = join(root, 'apps', 'rhythm3d');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[rhythm3d-smoke] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

function localDateKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

async function main() {
  if (!noBuild) {
    console.log('[rhythm3d-smoke] vite build apps/rhythm3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/rhythm3d/dist，请先构建');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-rhythm-smoke-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[rhythm3d-smoke] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?capture=1&governor=0&nosw=1`);
    const tNav = Date.now();
    await page.waitFor("window.__rhythm3d && window.__rhythm3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    const loadMs = Date.now() - tNav;
    await sleep(1000);

    const shots = [];
    const shot = async (name) => {
      const file = join(probesDir, `${stamp}-rhythm3d-smoke-${name}.png`);
      await page.screenshot(file);
      shots.push(file.slice(root.length + 1).replaceAll('\\', '/'));
    };
    const waitFor = async (predicate, timeoutMs, label) => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        const ok = await page.evaluate(`(() => { try { return !!(${predicate}); } catch (e) { return false; } })()`);
        if (ok) return true;
        await sleep(60);
      }
      throw new Error(`waitFor 超时：${label}`);
    };
    const click = (sel) => page.evaluate(`document.querySelector(${JSON.stringify(sel)})?.click()`);
    const state = () => page.evalJson('window.__rhythm3d.getState()');
    const dom = () => page.evalJson(`(() => {
      const H = window.__rhythm3d; const app = document.getElementById('app'); const ui = document.getElementById('ui');
      return { version: H.version, errors: H.errors.length, phase: app.dataset.phase, playing: app.dataset.playing, result: app.dataset.result ?? null, theme: app.dataset.theme, song: app.dataset.song, mode: app.dataset.mode, quality: app.dataset.quality, score: Number(app.dataset.score || 0), combo: Number(app.dataset.combo || 0), vfit: app.dataset.vfit ?? null, manifestOk: app.dataset.manifestOk ?? null, sw: app.dataset.sw ?? null, screen: ui.dataset.screen ?? null, modal: ui.dataset.modal ?? null, fullscreen: app.dataset.fullscreen ?? null };
    })()`);

    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(150);

    // ------------------------------------------------------------------ 1) 启动 + 菜单
    const menu = await page.evalJson(`(() => {
      const H = window.__rhythm3d; const R = (el) => { const b = el.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height) }; };
      const tabs = [...document.querySelectorAll('.r-menu .mode-tab')].map((b) => ({ mode: b.dataset.mode, on: b.classList.contains('is-active'), ...R(b) }));
      const cards = [...document.querySelectorAll('.r-menu .song-card')].map((b) => ({ song: b.dataset.song, on: b.classList.contains('is-active'), ...R(b) }));
      const cta = document.querySelector('.r-menu [data-act="start"]');
      const tops = [...document.querySelectorAll('.r-menu .menu-top-actions .icon-btn')].map((b) => ({ act: b.dataset.act, ...R(b) }));
      const s = H.getState(); const sc = s.scene || {};
      return { title: document.querySelector('.brand-title')?.textContent?.trim(), sub: document.querySelector('.brand-sub')?.textContent?.trim(), tabs, cards, cta: cta ? R(cta) : null, ctaLabel: cta?.textContent?.trim() ?? '', tops, stats: { quality: sc.quality, postfx: sc.postfx, flags: sc.postfxState?.flags ?? null, triangles: sc.triangles, calls: sc.calls, texturesTotal: sc.texturesTotal, eqBars: sc.eqBars, chartNotes: sc.chartNotes }, wl: s.whitelabel, layout: s.layout ? { ok: s.layout.ok } : null };
    })()`);
    const d0 = await dom();
    await shot('01-menu');
    add('boot', '启动就绪进入主菜单（版本一致 / 原生品牌「立体音轨」/ 无白标覆盖 / 默认霓虹主题 / 零错误 / manifest 校验通过）', d0.phase === 'menu' && d0.version === appVersion && menu.title === '立体音轨' && menu.wl?.active === false && d0.theme === 'neon' && d0.errors === 0 && d0.manifestOk === '1' && menu.stats.texturesTotal >= 21 && menu.stats.triangles > 10000, `loadMs=${loadMs} tris=${menu.stats.triangles} calls=${menu.stats.calls} tex=${menu.stats.texturesTotal} manifestOk=${d0.manifestOk}`);
    add('menu', '主菜单：三模式页签 + 三曲目卡 + 开始 CTA + 顶部三按钮（玩法 / 设置 / 全屏），触控 ≥44px', menu.tabs.length === 3 && menu.tabs[0].on === true && menu.tabs.every((b) => b.h >= 44 && b.w >= 60) && menu.cards.length === 3 && menu.cards[0].song === 'neon-pulse' && menu.cards[0].on === true && menu.cards.every((b) => b.h >= 60) && menu.cta && menu.cta.h >= 44 && menu.cta.w >= 200 && menu.tops.map((b) => b.act).join(',') === 'howto,settings,fullscreen' && menu.tops.every((b) => b.w >= 44 && b.h >= 44), JSON.stringify({ tabs: menu.tabs, cta: menu.cta, tops: menu.tops }));
    add('ultra', '主菜单默认画质 ultra：SSAO + Bloom + SMAA 后处理链生效，均衡器光柱 8 根', menu.stats.quality === 'ultra' && menu.stats.postfx === true && menu.stats.flags?.ssao === true && menu.stats.flags?.bloom === true && menu.stats.flags?.smaa === true && menu.stats.eqBars === 8, JSON.stringify({ q: menu.stats.quality, postfx: menu.stats.postfx, flags: menu.stats.flags, eq: menu.stats.eqBars }));

    // 真实点击曲目卡依次切换三舞台主题
    const themeFlow = [];
    for (const [song, theme] of [['cyber-drift', 'cyber'], ['starlight-rush', 'cosmic'], ['neon-pulse', 'neon']]) {
      await click(`.r-menu .song-card[data-song="${song}"]`);
      await sleep(760);
      themeFlow.push(await page.evalJson(`(() => { const H = window.__rhythm3d; const s = H.getState(); const ds = document.getElementById('app').dataset; return { want: '${theme}', theme: ds.theme, sceneTheme: s.scene?.theme ?? null, song: s.menuSong, menuSong: ds.song, on: document.querySelector('.r-menu .song-card.is-active')?.dataset.song ?? null, errors: H.errors.length }; })()`));
    }
    add('themes', '真实点击三曲目卡切换三舞台主题（cyber / cosmic / neon）：3D 场景与 dataset 同步、曲目卡高亮同步、零错误', themeFlow.every((t) => t.theme === t.want && t.sceneTheme === t.want && t.on === t.song && t.errors === 0), JSON.stringify(themeFlow.map((t) => `${t.theme}:${t.song}`)));

    // 真实点击玩法 / 设置 / 关闭
    await click('.r-menu .menu-top-actions [data-act="howto"]');
    await sleep(280);
    const howtoOpen = await page.evaluate("!!document.querySelector('#r-modal .modal-howto .howto-list li')");
    await shot('02-howto');
    await click('#r-modal [data-act="close-modal"]');
    await sleep(200);
    await click('.r-menu .menu-top-actions [data-act="settings"]');
    await sleep(280);
    const settingsOpen = await page.evaluate("!!document.querySelector('#r-modal .modal-settings .set-row')");
    await shot('03-settings');
    await click('#r-modal [data-act="set-speed"][data-v="3"]');
    await sleep(160);
    await click('#r-modal [data-act="set-judge"][data-v="relaxed"]');
    await sleep(200);
    const afterEdit = await state();
    await click('#r-modal [data-act="close-modal"]');
    await sleep(200);
    await click('.r-menu .menu-top-actions [data-act="settings"]');
    await sleep(280);
    const reopened = await page.evalJson(`(() => ({ speed: document.querySelector('#r-modal [data-act="set-speed"].is-active')?.dataset.v ?? null, judge: document.querySelector('#r-modal [data-act="set-judge"].is-active')?.dataset.v ?? null }))()`);
    await click('#r-modal [data-act="reset-options"]');
    await sleep(220);
    const afterReset = await state();
    await click('#r-modal [data-act="close-modal"]');
    await sleep(200);
    const modalClosed = await page.evaluate("document.querySelector('#r-modal').innerHTML === '' && !document.getElementById('ui').dataset.modal");
    add('modals', '玩法与设置弹层真实打开 / 关闭：改速度 3 + 判定宽松后重开弹层仍高亮（已落盘）→ 重置恢复默认（速度 2 / 标准）', howtoOpen && settingsOpen && afterEdit.options.speed === 3 && afterEdit.options.judge === 'relaxed' && reopened.speed === '3' && reopened.judge === 'relaxed' && afterReset.options.speed === 2 && afterReset.options.judge === 'normal' && modalClosed, JSON.stringify({ howtoOpen, settingsOpen, reopened, reset: { speed: afterReset.options.speed, judge: afterReset.options.judge }, modalClosed }));

    // ------------------------------------------------------------------ 2) 真实点击开始 → 倒计时 → 演奏
    await click('.r-menu [data-act="start"]');
    await page.waitFor("document.getElementById('app').dataset.phase === 'playing'", 8000, 'start stage');
    await sleep(420);
    const cd = await page.evalJson(`(() => { const s = window.__rhythm3d.getState(); const ds = document.getElementById('app').dataset; return { runPhase: s.runPhase, playing: ds.playing, song: ds.song, mode: ds.mode, screen: document.getElementById('ui').dataset.screen, countdownOn: document.getElementById('countdown')?.classList.contains('is-on') ?? false, cdText: document.getElementById('countdown-main')?.textContent ?? '' }; })()`);
    await shot('04-countdown');
    add('start', '真实点击「开始演奏」：进入曲目挑战（霓虹脉冲）→ 倒计时 3-2-1 显示 → HUD 面板切换', cd.runPhase === 'countdown' && cd.playing === '1' && cd.song === 'neon-pulse' && cd.mode === 'stage' && cd.screen === 'hud' && cd.countdownOn === true && ['3', '2', '1'].includes(cd.cdText), JSON.stringify(cd));

    await page.evaluate('window.__rhythm3d.advance()');
    await waitFor("document.getElementById('app').dataset.vfit === 'ok'", 5000, 'vfit ok');
    const started = await state();
    const d1 = await dom();
    add('playing', '倒计时结束进入内核 playing：时钟推进、布局取景 ok（三轨入画 / 判定线位于 50%–86% 高度）', started.phase === 'playing' && started.runPhase === 'playing' && d1.playing === '1' && started.layout?.ok === true && d1.vfit === 'ok' && started.totalNotes === 232, JSON.stringify({ phase: started.phase, layout: started.layout ? { edgeL: Math.round(started.layout.edgeL), edgeR: Math.round(started.layout.edgeR), judgeY: Math.round(started.layout.judgeY), spawnY: Math.round(started.layout.spawnY), ok: started.layout.ok } : null }));

    // 真实 Pointer 点按轨道 + 键盘打轨
    const cuesBefore = (await state()).cues;
    await page.evaluate(`(() => { const z = document.querySelector('.lane-zone[data-lane="1"]'); z.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true })); })()`);
    await sleep(180);
    const afterTap = await state();
    await page.evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD', bubbles: true }))`);
    await sleep(180);
    const afterKey = await state();
    add('input', '真实输入：Pointer 点按中轨（.lane-zone[data-lane=1]）与键盘 D 均触发判定事件（空拍 → empty 音效 cue 计数 +1）', afterTap.cues === cuesBefore + 1 && afterTap.lastCue === 'empty' && afterKey.cues === cuesBefore + 2 && afterKey.lastCue === 'empty', JSON.stringify({ cuesBefore, afterTap: [afterTap.cues, afterTap.lastCue], afterKey: [afterKey.cues, afterKey.lastCue] }));

    // 键盘 Esc 暂停 / 恢复
    await page.evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }))`);
    await sleep(260);
    const escPaused = await dom();
    await page.evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }))`);
    await sleep(260);
    const escResumed = await dom();
    add('keyboard', '键盘 Esc 暂停（进入 pause 弹层）→ 再按 Esc 恢复演奏（弹层清理）', escPaused.phase === 'paused' && escPaused.modal === 'pause' && escPaused.screen === 'hud' && escResumed.phase === 'playing' && escResumed.modal === null, JSON.stringify({ paused: escPaused.phase, pModal: escPaused.modal, resumed: escResumed.phase, rModal: escResumed.modal }));

    // ------------------------------------------------------------------ 3) 托管连击计分
    await page.evaluate('window.__rhythm3d.setAutoPlay(true)');
    await page.evaluate('window.__rhythm3d.seekTo(5600)');
    await waitFor('window.__rhythm3d.getState().judged >= 10', 16000, 'autoplay judged>=10');
    await sleep(120);
    const scored = await page.evalJson(`(() => { const H = window.__rhythm3d; const s = H.getState(); const ds = document.getElementById('app').dataset; return { judged: s.judged, score: s.score, combo: s.combo, maxCombo: s.maxCombo, accuracy: s.accuracy, counts: s.counts, dscore: ds.score, dcombo: ds.combo, hudScore: document.getElementById('hud-score')?.textContent?.trim(), hudCombo: document.getElementById('hud-combo')?.textContent?.trim(), hudAcc: document.getElementById('hud-acc')?.textContent?.trim(), pops: document.querySelectorAll('#hud-pops .pop').length, vfit: ds.vfit, layout: s.layout ? s.layout.ok : false }; })()`);
    await shot('05-play');
    add('score', '托管连击计分：≥10 音符全完美、得分 / 连击 / 准确率 100%、HUD 数字与 dataset 同步、飘字在屏、取景 ok', scored.judged >= 10 && scored.score > 0 && scored.combo >= 10 && scored.accuracy >= 0.9999 && scored.counts?.perfect >= 10 && scored.counts?.miss === 0 && Number(scored.dscore) === scored.score && Number(scored.dcombo) === scored.combo && scored.hudScore === scored.score.toLocaleString('en-US') && scored.hudCombo === String(scored.combo) && scored.hudAcc === '100.0%' && scored.vfit === 'ok' && scored.layout === true, JSON.stringify(scored));

    // 真实点击暂停按钮 → 暂停弹层 → 继续
    await page.evaluate('window.__rhythm3d.setAutoPlay(false)');
    await click('.r-hud [data-act="pause"]');
    await sleep(320);
    const p = await dom();
    const pStats = await page.evalJson(`(() => ({ title: document.querySelector('#r-modal .modal-title')?.textContent?.trim() ?? '', btns: [...document.querySelectorAll('#r-modal .modal-actions [data-act]')].map((b) => b.dataset.act) }))()`);
    await shot('06-pause');
    await click('#r-modal [data-act="resume"]');
    await sleep(300);
    const r = await dom();
    add('pause', '真实点击 HUD 暂停按钮：进入暂停弹层（继续 / 重开 / 设置 / 返回菜单）→ 点击继续恢复演奏', p.phase === 'paused' && p.modal === 'pause' && pStats.btns.join(',') === 'resume,restart,settings,quit' && r.phase === 'playing' && r.modal === null, JSON.stringify({ paused: p.phase, btns: pStats.btns, resumed: r.phase }));

    // ------------------------------------------------------------------ 4) 结算（托管跳到底）
    await page.evaluate('window.__rhythm3d.skipToResult()');
    await page.waitFor("document.getElementById('app').dataset.phase === 'result'", 6000, 'result');
    await sleep(700);
    const res1 = await page.evalJson(`(() => { const H = window.__rhythm3d; const s = H.getState(); const ds = document.getElementById('app').dataset; const pr = H.getProgress(); return { phase: ds.phase, result: ds.result, grade: document.querySelector('.result-grade')?.textContent?.trim(), stars: document.querySelector('.result-stars')?.textContent?.trim(), newBest: !!document.querySelector('.result-newbest'), score: Number(document.querySelector('#result-score')?.dataset.score ?? 0), chips: document.querySelectorAll('.result-chips > span').length, counts: document.querySelectorAll('.result-counts .cnt').length, actions: [...document.querySelectorAll('.result-actions [data-act]')].map((b) => b.dataset.act).join(','), plays: pr.songs['neon-pulse']?.plays ?? 0, best: pr.songs['neon-pulse']?.score ?? 0, toastOn: document.getElementById('r-toast')?.classList.contains('is-on') ?? false, stateScore: s.score, passed: s.passed, rGrade: s.result?.grade ?? null, vfit: ds.vfit ?? null }; })()`);
    await shot('07-result');
    add('result', '完整结算：评级 S+ / 三星 / 得分与内核一致 / 新纪录徽标 + toast / 四档计数 / 再来一次·下一首·返回菜单三按钮 / 进度落盘', res1.phase === 'result' && res1.result === 'win' && res1.grade === 'S+' && res1.stars === '★★★' && res1.newBest === true && res1.score === res1.stateScore && res1.score > 0 && res1.chips === 4 && res1.counts === 4 && res1.actions === 'retry,next,menu' && res1.plays === 1 && res1.best === res1.score && res1.toastOn === true && res1.passed === true && res1.rGrade === 'S+', JSON.stringify({ grade: res1.grade, score: res1.score, actions: res1.actions, plays: res1.plays, vfit: res1.vfit }));

    // 真实点击「再来一次」→ 第二次结算不重复新纪录
    await click('.r-result [data-act="retry"]');
    await page.waitFor("document.getElementById('app').dataset.phase === 'playing'", 6000, 'retry');
    await sleep(260);
    const retryState = await page.evalJson(`(() => { const s = window.__rhythm3d.getState(); const ds = document.getElementById('app').dataset; return { runPhase: s.runPhase, mode: ds.mode, song: ds.song, score: s.score, judged: s.judged }; })()`);
    await page.evaluate('window.__rhythm3d.skipToResult()');
    await page.waitFor("document.getElementById('app').dataset.phase === 'result'", 6000, 'result 2');
    await sleep(500);
    const res2 = await page.evalJson(`(() => { const H = window.__rhythm3d; const pr = H.getProgress(); return { newBest: !!document.querySelector('.result-newbest'), plays: pr.songs['neon-pulse']?.plays ?? 0, best: pr.songs['neon-pulse']?.score ?? 0, grade: document.querySelector('.result-grade')?.textContent?.trim() }; })()`);
    add('retry', '真实点击「再来一次」：立刻重开（倒计时 / 得分清零）→ 第二次结算同分不重复新纪录徽标、最佳分保持、游玩次数 +1', retryState.runPhase === 'countdown' && retryState.mode === 'stage' && retryState.song === 'neon-pulse' && retryState.score === 0 && res2.newBest === false && res2.plays === 2 && res2.best === res1.score && res2.grade === 'S+', JSON.stringify({ retryState, res2 }));

    // 真实点击「下一首」→ 赛博漂移 → 结算 → 返回菜单
    await click('.r-result [data-act="next"]');
    await page.waitFor("document.getElementById('app').dataset.phase === 'playing'", 6000, 'next song');
    await sleep(260);
    const nextState = await page.evalJson(`(() => { const s = window.__rhythm3d.getState(); const ds = document.getElementById('app').dataset; return { song: ds.song, theme: ds.theme, mode: ds.mode, runPhase: s.runPhase, bpm: s.bpm, totalNotes: s.totalNotes }; })()`);
    await page.evaluate('window.__rhythm3d.skipToResult()');
    await page.waitFor("document.getElementById('app').dataset.phase === 'result'", 6000, 'result cyber');
    await sleep(500);
    const resCyber = await page.evalJson(`(() => ({ grade: document.querySelector('.result-grade')?.textContent?.trim() ?? '', mode: document.querySelector('.result-mode')?.textContent?.trim() ?? '', nextBtn: !!document.querySelector('.result-actions [data-act="next"]') }))()`);
    await click('.r-result [data-act="menu"]');
    await page.waitFor("document.getElementById('app').dataset.phase === 'menu'", 6000, 'back to menu');
    await sleep(450);
    const backMenu = await dom();
    add('next', '真实点击「下一首」：切到赛博漂移（复古赛博主题 / 140 BPM / 333 音符）→ 结算 → 点击「返回菜单」回到主菜单', nextState.song === 'cyber-drift' && nextState.theme === 'cyber' && nextState.mode === 'stage' && nextState.runPhase === 'countdown' && nextState.bpm === 140 && nextState.totalNotes === 333 && resCyber.grade === 'S+' && resCyber.nextBtn === true && backMenu.phase === 'menu' && backMenu.screen === 'menu', JSON.stringify({ nextState, resCyber, back: backMenu.phase }));

    // ------------------------------------------------------------------ 5) 每日曲目
    await click('.r-menu .mode-tab[data-mode="daily"]');
    await sleep(350);
    const dailyMenu = await page.evalJson(`(() => { const s = window.__rhythm3d.getState(); const ds = document.getElementById('app').dataset; return { menuMode: s.menuMode, dsMode: ds.menuMode ?? null, cta: document.querySelector('.r-menu [data-act="start"]')?.textContent?.trim() ?? '', hasInfo: !!document.querySelector('.r-menu .info-card') }; })()`);
    await click('.r-menu [data-act="start"]');
    await page.waitFor("document.getElementById('app').dataset.phase === 'playing'", 8000, 'start daily');
    await sleep(260);
    const dailyStart = await page.evalJson(`(() => { const s = window.__rhythm3d.getState(); const ds = document.getElementById('app').dataset; return { mode: s.mode, dsMode: ds.mode, dailyKey: s.dailyKey, totalNotes: s.totalNotes, runPhase: s.runPhase }; })()`);
    await page.evaluate('window.__rhythm3d.advance()');
    await page.evaluate('window.__rhythm3d.setAutoPlay(true)');
    await waitFor('window.__rhythm3d.getState().judged >= 6', 18000, 'daily judged');
    await sleep(100);
    const dailyPlay = await page.evalJson(`(() => { const H = window.__rhythm3d; const s = H.getState(); return { judged: s.judged, score: s.score, combo: s.combo, chartSeed: s.result?.chartSeed ?? null, dailyKey: s.dailyKey, total: s.totalNotes }; })()`);
    await shot('08-daily-play');
    await page.evaluate('window.__rhythm3d.skipToResult()');
    await page.waitFor("document.getElementById('app').dataset.phase === 'result'", 6000, 'result daily');
    await sleep(500);
    const dailyRes = await page.evalJson(`(() => { const H = window.__rhythm3d; const pr = H.getProgress(); return { newBest: !!document.querySelector('.result-newbest'), dailyPlays: pr.daily.plays ?? 0, dailyKey: pr.daily.dateKey ?? null, hasMeta: !!document.querySelector('.result-meta'), nextBtn: !!document.querySelector('.result-actions [data-act="next"]') }; })()`);
    await shot('09-daily-result');
    await click('.r-result [data-act="menu"]');
    await page.waitFor("document.getElementById('app').dataset.phase === 'menu'", 6000, 'daily back');
    add('daily', '每日曲目：真实点击每日页签（今日谱面卡）→ 开始 → 今日确定性谱面（dailyKey 一致 / 音符数固定）→ 托管得分 → 结算记录当日最佳（无下一首按钮）', dailyMenu.menuMode === 'daily' && dailyMenu.hasInfo === true && dailyStart.mode === 'daily' && dailyStart.dsMode === 'daily' && dailyStart.dailyKey === localDateKey() && dailyStart.totalNotes > 150 && dailyPlay.judged >= 6 && dailyPlay.score > 0 && dailyRes.dailyKey === localDateKey() && dailyRes.dailyPlays === 1 && dailyRes.hasMeta === true && dailyRes.nextBtn === false, JSON.stringify({ cta: dailyMenu.cta, dailyStart, dailyPlay: { judged: dailyPlay.judged, score: dailyPlay.score, total: dailyPlay.total }, dailyRes }));

    // ------------------------------------------------------------------ 6) 无尽冲分
    await click('.r-menu .mode-tab[data-mode="endless"]');
    await sleep(350);
    const endMenu = await page.evalJson(`(() => { const s = window.__rhythm3d.getState(); return { menuMode: s.menuMode, cta: document.querySelector('.r-menu [data-act="start"]')?.textContent?.trim() ?? '', hasInfo: !!document.querySelector('.r-menu .info-card') }; })()`);
    await click('.r-menu [data-act="start"]');
    await page.waitFor("document.getElementById('app').dataset.phase === 'playing'", 8000, 'start endless');
    await sleep(260);
    const endStart = await page.evalJson(`(() => { const s = window.__rhythm3d.getState(); const ds = document.getElementById('app').dataset; return { mode: s.mode, dsMode: ds.mode, song: s.songId, livesLeft: s.livesLeft, livesMax: s.livesMax, durationMs: s.durationMs, totalNotes: s.totalNotes }; })()`);
    await page.evaluate('window.__rhythm3d.advance()');
    await page.evaluate('window.__rhythm3d.setAutoPlay(true)');
    await waitFor('window.__rhythm3d.getState().judged >= 6', 18000, 'endless judged');
    await sleep(100);
    const endPlay = await page.evalJson(`(() => { const H = window.__rhythm3d; const s = H.getState(); return { judged: s.judged, score: s.score, combo: s.combo, livesLeft: s.livesLeft, hudLives: document.getElementById('hud-lives')?.textContent ?? '' }; })()`);
    await shot('10-endless-play');
    await page.evaluate('window.__rhythm3d.skipToResult()');
    await page.waitFor("document.getElementById('app').dataset.phase === 'result'", 6000, 'result endless');
    await sleep(500);
    const endRes = await page.evalJson(`(() => { const s = window.__rhythm3d.getState(); return { resultMode: document.querySelector('.result-mode')?.textContent?.trim() ?? '', grade: document.querySelector('.result-grade')?.textContent?.trim() ?? '', cnts: document.querySelectorAll('.result-counts .cnt').length, reason: s.result?.reason ?? null, passed: s.result?.passed ?? null, nextBtn: !!document.querySelector('.result-actions [data-act="next"]') }; })()`);
    await shot('11-endless-result');
    await click('.r-result [data-act="menu"]');
    await page.waitFor("document.getElementById('app').dataset.phase === 'menu'", 6000, 'endless back');
    add('endless', '无尽冲分：真实点击无尽页签 → 开始（默认 5 命 / 90 秒谱面 / 蓝调曲目）→ 托管连击、HUD 生命显示 → 结算（无尽标题 / 5 档计数含空拍 / 无下一首）', endMenu.menuMode === 'endless' && endMenu.hasInfo === true && endStart.mode === 'endless' && endStart.dsMode === 'endless' && endStart.livesMax === 5 && endStart.livesLeft === 5 && endStart.durationMs >= 89000 && endPlay.judged >= 6 && endPlay.score > 0 && endPlay.livesLeft === 5 && endPlay.hudLives === '♥♥♥♥♥' && endRes.grade.length >= 1 && endRes.cnts === 5 && endRes.nextBtn === false, JSON.stringify({ endStart, endPlay, endRes }));

    // ------------------------------------------------------------------ 7) 画质三档 + 语言切换
    await click('.r-menu .menu-top-actions [data-act="settings"]');
    await sleep(280);
    await click('#r-modal [data-act="set-quality"][data-v="smooth"]');
    await sleep(800);
    const qSmooth = await page.evalJson(`(() => { const s = window.__rhythm3d.getState(); return { setting: s.qualitySetting, quality: s.quality, ds: document.getElementById('app').dataset.quality, postfx: s.scene?.postfx ?? null }; })()`);
    await click('#r-modal [data-act="set-quality"][data-v="high"]');
    await sleep(800);
    const qHigh = await page.evalJson(`(() => { const s = window.__rhythm3d.getState(); return { setting: s.qualitySetting, quality: s.quality, ds: document.getElementById('app').dataset.quality, postfx: s.scene?.postfx ?? null }; })()`);
    await click('#r-modal [data-act="set-quality"][data-v="auto"]');
    await sleep(900);
    const qAuto = await page.evalJson(`(() => { const s = window.__rhythm3d.getState(); return { setting: s.qualitySetting, quality: s.quality, ds: document.getElementById('app').dataset.quality, postfx: s.scene?.postfx ?? null }; })()`);
    add('quality', '画质三档真实切换：smooth（关后处理）→ high（开后处理）→ auto（governor=0 锁定 ultra）', qSmooth.setting === 'smooth' && qSmooth.quality === 'smooth' && qSmooth.postfx === false && qHigh.setting === 'high' && qHigh.quality === 'high' && qHigh.postfx === true && qAuto.setting === 'auto' && qAuto.quality === 'ultra' && qAuto.postfx === true, JSON.stringify({ qSmooth, qHigh, qAuto }));

    await click('#r-modal [data-act="set-lang"][data-v="en"]');
    await sleep(260);
    const enTitle = await page.evaluate("document.querySelector('.brand-title')?.textContent?.trim() ?? ''");
    await click('#r-modal [data-act="set-lang"][data-v="zh"]');
    await sleep(260);
    const zhTitle = await page.evaluate("document.querySelector('.brand-title')?.textContent?.trim() ?? ''");
    await click('#r-modal [data-act="close-modal"]');
    await sleep(200);
    add('lang', '语言切换：English → 品牌标题变「Beat Lane」，切回中文 → 「立体音轨」，弹层关闭干净', enTitle === 'Beat Lane' && zhTitle === '立体音轨' && (await page.evaluate("document.querySelector('#r-modal').innerHTML === ''")), JSON.stringify({ enTitle, zhTitle }));

    // ------------------------------------------------------------------ 8) 零报错 + 报告
    const final = await dom();
    const errorsTotal = await page.evaluate('JSON.stringify(window.__rhythm3d.errors)');
    add('errors', '全流程零报错：运行时 errors 0 / 控制台错误 0 / 未捕获异常 0 / 资源加载失败 0 / HTTP ≥400 为 0', final.errors === 0 && page.consoleErrors.length === 0 && page.exceptions.length === 0 && page.loadingFailed.length === 0 && page.httpErrors.length === 0, JSON.stringify({ runtime: errorsTotal, console: page.consoleErrors.length, exceptions: page.exceptions.length, loadingFailed: page.loadingFailed.length, http: page.httpErrors.length }));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      suite: 'rhythm3d-smoke',
      generatedAt: new Date().toISOString(),
      appVersion,
      browser: await conn.send('Browser.getVersion').then((v) => v.product).catch(() => 'unknown'),
      loadMs,
      stage: { calls: menu.stats.calls, triangles: menu.stats.triangles, texturesTotal: menu.stats.texturesTotal, eqBars: menu.stats.eqBars, quality: 'ultra', dpr: 2, postfx: true, theme: 'neon' },
      checks,
      shots,
    };
    const reportFile = join(probesDir, `${stamp}-rhythm3d-smoke.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[rhythm3d-smoke] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} loadMs=${loadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[rhythm3d-smoke] FATAL', error?.stack ?? error);
  process.exit(2);
});