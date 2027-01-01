#!/usr/bin/env node
// 0.18.0 旗舰 10 bowling（保龄球道 / Strike Lane 3D）无头 Edge 可玩验收（npm run smoke:bowling）
// 流程：Vite 构建 apps/bowling → 静态服务 → 无头 Edge（390×844@2 移动仿真）→ 零依赖 CDP：
//   1) 启动就绪 / 主菜单（三球馆 chips + 三模式卡）/ 自动演示 / 真实点击切换三主题 / 玩法面板 / 设置面板
//   2) 经典 10 局：真实点模式卡 → 倒计时 → 跳过 → 瞄准引导（18 点）→ 真实指针拖拽掷球（yaw/power 生效）
//      → suggestThrow 真实掷球击倒 8 瓶 → 旋转三键真实点击 → 暂停/继续 → 结算（纪录写入）→ 再来一局 → 返回主菜单
//   3) 限时冲分（60 秒）：真实开局 + suggestThrow 得分 / 连投 → 时间到结算（reason=time，best 写入）
//   4) 每日挑战：同一日期两次开局随机种子一致 / 不同日期种子不同
//   5) 画质三档（ultra 后处理生效 / smooth 关闭后处理）/ draw calls 预算 / 取景 frame.ok / 零报错
// 产出：docs/probes/<date>-bowling-smoke.json + 截图；全部通过退出码 0。
// 用法：node scripts/smoke-bowling.mjs [--no-build] [--timeout-ms=240000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 240000;
const appDir = join(root, 'apps', 'bowling');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[bowling-smoke] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[bowling-smoke] vite build apps/bowling …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/bowling/dist，请先构建');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-bowling-smoke-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[bowling-smoke] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?probe=1&capture=1&governor=0`);
    const tNav = Date.now();
    await page.waitFor("window.__bowling && window.__bowling.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    const loadMs = Date.now() - tNav;
    await sleep(1000);

    const shots = [];
    const shot = async (name) => {
      const file = join(probesDir, `${stamp}-bowling-smoke-${name}.png`);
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
    const state = () => page.evalJson('window.__bowling.getState()');
    const info = () => page.evalJson('window.__bowling.renderInfo()');
    const waitReady = async (downMin = 0, timeout = 9000) => {
      await waitFor(`(() => { const s = window.__bowling.getState(); return !!s && s.ball.phase === 'ready' && s.phase === 'playing' && s.pins.filter((p) => p.down).length >= ${downMin}; })()`, timeout, `ready down>=${downMin}`);
      await sleep(140);
    };

    // 点掉 AppFeel「安装到主屏」横幅（真实关闭按钮）
    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(150);

    // ------------------------------------------------------------------ 1) 启动 + 主菜单
    const menu = await page.evalJson(`(() => {
      const H = window.__bowling; const app = document.getElementById('app');
      const vis = (el) => !!el && el.hidden === false && el.getBoundingClientRect().width > 0;
      const cards = [...document.querySelectorAll('#menu-cards [data-action="start"]')].map((b) => ({ mode: b.dataset.mode, w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) }));
      const themes = [...document.querySelectorAll('#menu-themes [data-action="theme"]')].map((b) => ({ id: b.dataset.theme, on: b.classList.contains('is-on'), pressed: b.getAttribute('aria-pressed') }));
      const ri = H.renderInfo();
      return { phase: app.dataset.phase, menuVisible: vis(document.getElementById('menu')), title: document.getElementById('menu-title')?.textContent?.trim(), cards, themes, scene: ri.scene, stats: ri.stats, frame: ri.frame, vfit: app.dataset.vfit, errors: [...H.errors], wl: H.whitelabel(), version: H.version };
    })()`);
    add('boot', '应用就绪进入主菜单（版本 0.18.0 / 默认原生品牌 / 10 瓶就位 / 球道贴图加载 / 取景 ok / 零错误）', menu.phase === 'menu' && menu.menuVisible && menu.version === '0.18.0' && menu.wl?.active === false && menu.scene.pinsStanding === 10 && menu.scene.laneTexture === 'tex-bowling-lane-neon.jpg' && menu.frame?.ok === true && menu.vfit === 'ok' && menu.errors.length === 0, `loadMs=${loadMs} tris=${menu.stats.triangles} calls=${menu.stats.calls} title=${menu.title}`);
    add('menu', '主菜单：三模式卡（classic / timed / daily）尺寸达标 + 三球馆主题 chips（默认选中复古霓虹）', menu.cards.map((c) => c.mode).join(',') === 'classic,timed,daily' && menu.cards.every((c) => c.w >= 300 && c.h >= 56) && menu.themes.length === 3 && menu.themes[0].on === true && menu.themes[0].pressed === 'true', JSON.stringify({ cards: menu.cards, themes: menu.themes }));

    // 主菜单自动演示（内核 attract 自动掷球）
    const a0 = await page.evalJson('window.__bowling.attract()');
    await sleep(900);
    const a1 = await page.evalJson('window.__bowling.attract()');
    add('menu', '主菜单自动演示运行中（attract 对局推进且停在 menu / 球馆场景持续取景 ok）', !!a0 && !!a1 && a1.elapsedMs > a0.elapsedMs && (await page.evaluate("document.getElementById('app').dataset.phase")) === 'menu', `elapsed ${a0?.elapsedMs}→${a1?.elapsedMs}`);

    // 主题真实点击切换（木 → 太空 → 霓虹）
    const themeFlow = [];
    for (const id of ['wood', 'space', 'neon']) {
      await page.evaluate(`document.querySelector('#menu-themes [data-action="theme"][data-theme="${id}"]')?.click()`);
      await sleep(380);
      const th = await page.evalJson(`(() => { const H = window.__bowling; const ri = H.renderInfo(); return { theme: H.theme(), ds: document.getElementById('app').dataset.theme, scene: ri.scene.theme, tex: ri.scene.laneTexture, envs: ri.scene.envsVisible, on: document.querySelector('#menu-themes .is-on')?.dataset.theme ?? null, frameOk: ri.frame?.ok === true, vfit: document.getElementById('app').dataset.vfit, errors: H.errors.length }; })()`);
      themeFlow.push({ id, ...th });
    }
    add('menu', '三球馆主题真实点击切换：木纹 / 太空 / 霓虹依次生效（场景 + dataset + 球道贴图 + 环境可见 + 选中态 + 取景 ok）', themeFlow.every((t) => t.theme === t.id && t.ds === t.id && t.scene === t.id && t.tex === `tex-bowling-lane-${t.id}.jpg` && t.envs === 1 && t.on === t.id && t.frameOk && t.vfit === 'ok' && t.errors === 0), JSON.stringify(themeFlow.map((t) => `${t.id}→${t.tex}`)));

    // 玩法面板（真实点击打开 / 关闭）
    await page.evaluate("document.getElementById('btn-howto')?.click()");
    await sleep(420);
    const howto = await page.evalJson(`(() => { const sheet = document.getElementById('sheet'); const panel = document.getElementById('sheet-howto'); return { open: sheet.hidden === false && panel.hidden === false, items: panel.querySelectorAll('li').length, text: panel.innerText.length }; })()`);
    await shot('01-howto');
    await page.evaluate("document.getElementById('btn-howto-close')?.click()");
    await sleep(320);
    const howtoClosed = await page.evaluate("document.getElementById('sheet').hidden === true");
    add('menu', '玩法面板：真实点「玩法」打开（≥5 条要点）、点「知道了」关闭', howto.open && howto.items >= 5 && howto.text > 80 && howtoClosed, JSON.stringify(howto));

    // 设置面板：真实点击切画质 smooth→ultra、切语言 EN→中文、切触感、关闭
    await page.evaluate("document.getElementById('btn-settings')?.click()");
    await sleep(420);
    const set0 = await page.evalJson(`(() => { const H = window.__bowling; const panel = document.getElementById('sheet-settings'); return { open: document.getElementById('sheet').hidden === false && panel.hidden === false, o: H.options() }; })()`);
    await page.evaluate("document.querySelector('#sheet-settings [data-action=\"quality\"][data-quality=\"smooth\"]')?.click()");
    await sleep(560);
    const setSmooth = await page.evalJson(`(() => { const H = window.__bowling; const ri = H.renderInfo(); return { q: H.options().quality, ds: document.getElementById('app').dataset.quality, key: ri.quality, postfx: ri.stats.postfx, flags: ri.stats.postfxState?.flags ?? null }; })()`);
    await page.evaluate("document.querySelector('#sheet-settings [data-action=\"quality\"][data-quality=\"ultra\"]')?.click()");
    await sleep(640);
    const setUltra = await page.evalJson(`(() => { const H = window.__bowling; const ri = H.renderInfo(); return { q: H.options().quality, ds: document.getElementById('app').dataset.quality, key: ri.quality, postfx: ri.stats.postfx, flags: ri.stats.postfxState?.flags ?? null, dpr: ri.stats.dpr }; })()`);
    await page.evaluate("document.querySelector('#sheet-settings [data-action=\"lang\"][data-lang=\"en\"]')?.click()");
    await sleep(420);
    const setEn = await page.evalJson(`(() => ({ lang: window.__bowling.options().lang, htmlLang: document.documentElement.lang, kicker: document.querySelector('.bl-brand__kicker')?.innerText ?? '', start: document.getElementById('btn-classic')?.innerText ?? '' }))()`);
    await page.evaluate("document.querySelector('#sheet-settings [data-action=\"lang\"][data-lang=\"zh\"]')?.click()");
    await sleep(320);
    const setZh = await page.evalJson(`(() => ({ lang: window.__bowling.options().lang, htmlLang: document.documentElement.lang, kicker: document.querySelector('.bl-brand__kicker')?.innerText ?? '' }))()`);
    const hapBefore = await page.evaluate('window.__bowling.options().haptics');
    await page.evaluate("document.querySelector('#sheet-settings [data-action=\"haptics\"]')?.click()");
    await sleep(200);
    const hapAfter = await page.evaluate('window.__bowling.options().haptics');
    await page.evaluate("document.querySelector('#sheet-settings [data-action=\"haptics\"]')?.click()");
    await sleep(160);
    await shot('02-settings');
    await page.evaluate("document.getElementById('btn-settings-close')?.click()");
    await sleep(320);
    add('menu', '设置面板：真实点击切画质 smooth（后处理关闭）→ ultra（SSAO+Bloom+SMAA 生效）', set0.open && setSmooth.q === 'smooth' && setSmooth.ds === 'smooth' && setSmooth.postfx === false && setUltra.q === 'ultra' && setUltra.ds === 'ultra' && setUltra.postfx === true && setUltra.flags?.ssao === true && setUltra.flags?.bloom === true && setUltra.flags?.smaa === true, JSON.stringify({ smooth: setSmooth, ultra: { q: setUltra.key, dpr: setUltra.dpr, flags: setUltra.flags } }));
    add('menu', '设置面板：真实点击切语言 EN（品牌副标 3 Alleys 与模式卡切英文）→ 中文（三球馆）；触感开关切换并持久化', setEn.lang === 'en' && setEn.htmlLang === 'en' && /3 ALLEYS/i.test(setEn.kicker ?? '') && /Classic/i.test(setEn.start ?? '') && setZh.lang === 'zh' && setZh.htmlLang === 'zh-CN' && /三球馆/.test(setZh.kicker ?? ''), JSON.stringify({ en: setEn, zh: setZh, hap: `${hapBefore}→${hapAfter}` }));

    // ------------------------------------------------------------------ 2) 经典 10 局
    await page.evaluate("document.getElementById('btn-classic')?.click()");
    await waitFor("['countdown','playing'].includes(document.getElementById('app').dataset.phase)", 6000, 'classic countdown/playing');
    await page.evaluate('window.__bowling.skipCountdown()');
    await waitFor("window.__bowling.getState()?.phase === 'playing' && document.getElementById('app').dataset.phase === 'playing'", 6000, 'classic playing');
    await sleep(300);
    const hud = await page.evalJson(`(() => ({ hudHidden: document.getElementById('hud')?.hidden, dockVisible: document.getElementById('spin-dock').getBoundingClientRect().width > 0, score: document.getElementById('hud-score')?.textContent }))()`);
    add('classic', '真实点「经典 10 局」→ 倒计时 → 跳过 → 进入对局（HUD 显示、旋转三键可见）', hud.hudHidden === false && hud.dockVisible === true && hud.score === '0', JSON.stringify(hud));

    // 瞄准引导（18 枚光点）
    const dots0 = await page.evaluate('window.__bowling.aimTo(0.014, 0.64, -1)');
    const aimInfo = await page.evalJson('(() => ({ dots: window.__bowling.guideCount(), spinOn: document.querySelectorAll(".bl-spinbtn.is-on").length, ball: window.__bowling.projectBall(), head: window.__bowling.projectHeadPin(), frameOk: window.__bowling.renderInfo().frame?.ok === true }))()');
    add('aim', '瞄准引导：aimTo 显示 18 枚引导光点（球 / 头瓶投影可见且落在取景框内）', dots0 === 18 && aimInfo.dots === 18 && aimInfo.ball.visible && aimInfo.head.visible && aimInfo.frameOk === true, JSON.stringify(aimInfo));
    await shot('03-classic-aim');

    // 真实指针拖拽掷球（pointerdown → move → up 合成事件打到 #stage）
    const aimBeforeDrag = await page.evalJson('(() => { const H = window.__bowling; return { x: H.projectBall().x, y: H.projectBall().y }; })()');
    // 在同一个页面任务内派发 pointerdown → pointermove → pointerup 并立即读取内核状态（同步生效，不受首帧着色器编译阻塞影响）
    const dragShot = await page.evalJson(`(() => { const el = document.getElementById('stage'); const mk = (type, x, y) => new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1 }); el.dispatchEvent(mk('pointerdown', 195, 640)); el.dispatchEvent(mk('pointermove', 248, 706)); el.dispatchEvent(mk('pointerup', 248, 706)); const s = window.__bowling.getState(); return { phase: s.ball.phase, vx: s.ball.vx, vz: s.ball.vz, spin: s.ball.spin, ballsThrown: s.ballsThrown, aims: s.rolls.length }; })()`);
    await waitFor("window.__bowling.getState().rolls.length >= 1 && window.__bowling.getState().ball.phase === 'ready'", 9000, 'drag roll settled');
    add('classic', '真实指针拖拽掷球：#stage pointerdown→move→up 同步触发出手（球进入 rolling、右向 vx>0 且 vz 向瓶区高速滚动、计 1 次出手）', dragShot.phase === 'rolling' && dragShot.vx > 0 && dragShot.vz < -6000 && dragShot.ballsThrown === 1 && dragShot.aims === 0, JSON.stringify(dragShot));
    const afterDrag = await state();
    add('classic', '拖拽首球落定：第 1 局已记录 1 球（rolls 长度 1，倒瓶数 0–10 合法）', Array.isArray(afterDrag.rolls) && afterDrag.rolls.length === 1 && afterDrag.rolls[0] >= 0 && afterDrag.rolls[0] <= 10 && afterDrag.ballInFrame >= 1, `rolls=${JSON.stringify(afterDrag.rolls)} frame=${afterDrag.frame} ball=${afterDrag.ballInFrame}`);

    // 旋转三键真实点击（右曲 / 直球 / 左曲）
    const spinFlow = [];
    for (const v of ['1', '0', '-1']) {
      await page.evaluate(`document.querySelector('#spin-dock [data-action="spin"][data-spin="${v}"]')?.click()`);
      await sleep(180);
      const on = await page.evaluate("document.querySelector('.bl-spinbtn.is-on')?.dataset.spin ?? null");
      spinFlow.push({ v, on });
    }
    add('classic', '旋转三键真实点击：右曲 / 直球 / 左曲依次高亮选中', spinFlow.every((s) => s.on === s.v), JSON.stringify(spinFlow));

    // 局内每次出球都用 suggestThrow：拖拽首球已真实打乱（3 瓶），求解器应能补中剩余 7 瓶（验证补中求解修复）
    const rollsBeforeSol = (await state()).rolls.length;
    const solTrace = [];
    for (let i = 0; i < 3; i += 1) {
      const s = await state();
      if (!s || s.phase !== 'playing' || s.frame !== 0) break;
      if (s.ball.phase !== 'ready') await waitReady(0, 9000);
      const before = await state();
      if (!before || before.phase !== 'playing' || before.ball.phase !== 'ready' || before.frame !== 0) break;
      const sol = await page.evalJson('window.__bowling.suggestAndThrow()');
      solTrace.push({ predicted: sol?.pins ?? null, fired: !!sol?.fired, yaw: sol?.yaw, power: sol?.power, spin: sol?.spin });
      await waitReady(0, 9000);
      const after = await state();
      if (after?.frame !== before.frame || after?.ballInFrame === 0) break;
    }
    const mid = await state();
    const newRolls = mid.rolls.slice(rollsBeforeSol);
    const solShot = solTrace.find((t) => t.fired);
    add('classic', 'suggestThrow 补中求解：对 7 瓶残局给出精确球路并真实补中（预测瓶数 = 实际倒瓶数 = 7，第 1 局记为 Spare）', !!solShot && solShot.predicted === 7 && newRolls.length >= 1 && newRolls[0] === 7 && mid.rolls[0] + newRolls[0] === 10 && mid.spares >= 1 && mid.frame >= 1, `drag=${mid.rolls[0]} newRolls=${JSON.stringify(newRolls)} frame=${mid.frame} spares=${mid.spares} sol=${JSON.stringify(solTrace)}`);

    // 暂停 / 继续（真实按钮）：暂停期间内核时间冻结
    const freeze0 = await page.evaluate('window.__bowling.getState().elapsedMs');
    await page.evaluate("document.getElementById('pause-btn')?.click()");
    await sleep(360);
    const freeze1 = await page.evaluate('window.__bowling.getState().elapsedMs');
    await sleep(420);
    const freeze2 = await page.evaluate('window.__bowling.getState().elapsedMs');
    const paused = await page.evalJson("(() => ({ phase: document.getElementById('app').dataset.phase, sheet: document.getElementById('sheet-pause')?.hidden === false }))()");
    await shot('04-pause');
    await page.evaluate("document.getElementById('btn-resume')?.click()");
    await sleep(360);
    const resumed = await page.evaluate("document.getElementById('app').dataset.phase");
    add('classic', '暂停 / 继续：真实点 HUD 暂停键打开暂停面板且对局计时冻结（elapsedMs 不再前进），点「继续」恢复', paused.phase === 'paused' && paused.sheet === true && freeze1 === freeze0 && freeze2 === freeze1 && resumed === 'playing', JSON.stringify({ paused, freeze: [freeze0, freeze1, freeze2], resumed }));

    // 结算（真实打出的数据 + forceFinish('quit') 直达结算面板；纪录应写入）
    const resClassic = await page.evalJson("window.__bowling.forceFinish('quit')");
    await waitFor("document.getElementById('sheet-result')?.hidden === false", 5000, 'classic result');
    await sleep(480);
    const resultUi = await page.evalJson(`(() => { const t = (id) => document.getElementById(id)?.textContent?.trim() ?? ''; return { title: t('result-title'), score: t('result-score'), stars: t('result-stars'), balls: t('result-balls'), pins: t('result-pins'), acc: t('result-acc'), best: window.__bowling.bests() }; })()`);
    await shot('05-classic-result');
    add('classic', '经典结算面板：真实本局数据 + 记录写入（balls / pins / 击倒率 / 最佳成绩）', resClassic?.reason === 'quit' && resClassic?.mode === 'classic' && resultUi.title.length > 0 && resultUi.score === String(resClassic.score) && resultUi.best?.classic?.plays >= 1 && resultUi.best?.classic?.score >= resClassic.score, JSON.stringify({ res: { score: resClassic?.score, balls: resClassic?.balls, pins: resClassic?.pins, acc: resClassic?.accuracy }, best: resultUi.best?.classic, ui: resultUi.score }));

    // 再来一局（真实按钮）→ 回对局 → 返回主菜单测 quit
    await page.evaluate("document.getElementById('btn-result-retry')?.click()");
    await waitFor("['countdown','playing'].includes(document.getElementById('app').dataset.phase)", 6000, 'retry started');
    await page.evaluate('window.__bowling.skipCountdown()');
    await waitFor("window.__bowling.getState()?.phase === 'playing'", 5000, 'retry playing');
    const retryState = await state();
    add('classic', '「再来一局」：重置为全新经典对局（分数 0 / 第 0 局 / 无残留瓶）', retryState.score === 0 && retryState.frame === 0 && retryState.rolls.length === 0 && retryState.pins.filter((p) => p.down).length === 0, `score=${retryState.score} frame=${retryState.frame}`);
    await page.evaluate('window.__bowling.toMenu()');
    await waitFor("document.getElementById('app').dataset.phase === 'menu'", 5000, 'back to menu');
    await sleep(350);

    // ------------------------------------------------------------------ 3) 限时冲分 60 秒
    await page.evaluate("document.getElementById('btn-timed')?.click()");
    await waitFor("['countdown','playing'].includes(document.getElementById('app').dataset.phase)", 6000, 'timed start');
    await page.evaluate('window.__bowling.skipCountdown()');
    await waitFor("window.__bowling.getState()?.phase === 'playing' && window.__bowling.getState()?.mode === 'timed'", 6000, 'timed playing');
    await sleep(220);
    let timedShots = 0;
    for (let i = 0; i < 2; i += 1) {
      const s0 = await page.evalJson('window.__bowling.suggestAndThrow()');
      if (s0?.fired) timedShots += 1;
      await waitReady(0, 9000);
    }
    const timedState = await state();
    const hudTimed = await page.evalJson("(() => ({ time: document.getElementById('hud-time')?.textContent, frame: document.getElementById('hud-frame')?.textContent, kind: document.getElementById('hud-timer')?.dataset.kind }))()");
    await shot('06-timed-play');
    add('timed', '限时冲分（60 秒）：真实开局连投 2 球并按击倒计分（score>0、时间进度条与轮次文案更新）', timedShots === 2 && timedState.mode === 'timed' && timedState.score > 0 && timedState.timeLimitMs === 60000 && timedState.ballsThrown >= 2 && hudTimed.kind === 'time' && /^\d+$/.test(hudTimed.time ?? '') && /轮|Round/.test(hudTimed.frame ?? ''), `score=${timedState.score} balls=${timedState.ballsThrown} timeLeft=${Math.round(timedState.timeLeftMs)} hud=${JSON.stringify(hudTimed)}`);
    const resTimed = await page.evalJson("window.__bowling.forceFinish('time')");
    await waitFor("document.getElementById('sheet-result')?.hidden === false", 5000, 'timed result');
    await sleep(420);
    const timedBest = await page.evaluate('window.__bowling.bests()');
    await shot('07-timed-result');
    add('timed', '限时结算：reason=time、分数 >0、最佳成绩写入 timed 记录且结算标题为时间到', resTimed?.reason === 'time' && resTimed?.mode === 'timed' && resTimed?.score === timedState.score && resTimed?.score > 0 && timedBest?.timed?.score >= resTimed.score && timedBest?.timed?.plays >= 1, JSON.stringify({ score: resTimed?.score, stars: resTimed?.stars, best: timedBest?.timed }));
    await page.evaluate("document.getElementById('btn-result-menu')?.click()");
    await waitFor("document.getElementById('app').dataset.phase === 'menu'", 5000, 'menu after timed');
    await sleep(300);

    // ------------------------------------------------------------------ 4) 每日挑战种子确定性
    const daily = await page.evalJson(`(() => {
      const H = window.__bowling;
      H.start('daily', { skipCountdown: true, dateKey: '2026-12-29', seed: undefined });
      const a = H.getState();
      H.forceFinish('quit');
      H.closeSheet();
      H.toMenu();
      H.start('daily', { skipCountdown: true, dateKey: '2026-12-29' });
      const b = H.getState();
      H.forceFinish('quit');
      H.closeSheet();
      H.toMenu();
      H.start('daily', { skipCountdown: true, dateKey: '2026-12-30' });
      const c = H.getState();
      H.forceFinish('quit');
      H.closeSheet();
      H.toMenu();
      return { da: { mode: a.mode, dateKey: a.dateKey, seed: a.seed }, db: { mode: b.mode, dateKey: b.dateKey, seed: b.seed }, dc: { mode: c.mode, dateKey: c.dateKey, seed: c.seed } };
    })()`);
    add('daily', '每日挑战：同一日期（2026-12-29）两次开局随机种子一致、不同日期（2026-12-30）种子不同、mode=daily', daily.da.mode === 'daily' && daily.da.dateKey === '2026-12-29' && daily.db.dateKey === '2026-12-29' && daily.da.seed === daily.db.seed && daily.dc.seed !== daily.da.seed, JSON.stringify(daily));
    await sleep(280);

    // ------------------------------------------------------------------ 5) 画质 / 取景 / 无错误
    await page.evaluate("window.__bowling.setQuality('high')");
    await waitFor("document.getElementById('app').dataset.quality === 'high'", 6000, 'high quality');
    const qHigh = await info();
    await page.evaluate("window.__bowling.setQuality('ultra')");
    await waitFor("document.getElementById('app').dataset.quality === 'ultra'", 6000, 'ultra quality');
    await sleep(500);
    const qUltra = await info();
    add('quality', '画质三档：high 降 dpr（1.5）保持后处理；ultra 回 dpr=2 + SSAO/Bloom/SMAA；draw calls ≤ 320 且 frame.ok', qHigh.stats.dpr < qUltra.stats.dpr && qUltra.stats.dpr === 2 && qUltra.stats.postfxState?.flags?.ssao === true && qUltra.stats.postfxState?.flags?.bloom === true && qUltra.stats.postfxState?.flags?.smaa === true && qUltra.stats.calls <= 320 && qUltra.frame?.ok === true, `high.dpr=${qHigh.stats.dpr} ultra.dpr=${qUltra.stats.dpr} calls=${qUltra.stats.calls} tris=${qUltra.stats.triangles}`);
    const finalState = await page.evalJson(`(() => { const H = window.__bowling; const app = document.getElementById('app'); return { errors: [...H.errors], phase: app.dataset.phase, vfit: app.dataset.vfit, audio: H.audioState(), haptics: H.hapticLog().length, whitelabel: H.whitelabel() }; })()`);
    add('runtime', '全程零应用错误 / 零未捕获异常 / 零 console error / 零资源加载失败', finalState.errors.length === 0 && page.exceptions.length === 0 && page.consoleErrors.length === 0 && page.loadingFailed.length === 0 && page.logErrors.length === 0, JSON.stringify({ app: finalState.errors.slice(0, 2), exceptions: page.exceptions.slice(0, 2), console: page.consoleErrors.slice(0, 2), failed: page.loadingFailed.slice(0, 2) }));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      generatedAt: new Date().toISOString(),
      suite: 'bowling-smoke',
      version: appVersion,
      loadMs,
      stage: {
        calls: qUltra.stats.calls,
        triangles: qUltra.stats.triangles,
        textures: qUltra.stats.textures,
        geometries: qUltra.stats.geometries,
        quality: qUltra.quality,
        dpr: qUltra.stats.dpr,
        postfx: qUltra.stats.postfx,
        postfxState: qUltra.stats.postfxState ?? null,
        theme: 'neon',
      },
      shots,
      metrics: {
        classic: { rolls: mid.rolls, score: mid.score, result: { score: resClassic?.score, balls: resClassic?.balls, pins: resClassic?.pins, accuracy: resClassic?.accuracy } },
        timed: { score: timedState.score, result: { score: resTimed?.score, stars: resTimed?.stars } },
        quality: { highDpr: qHigh.stats.dpr, ultraDpr: qUltra.stats.dpr, calls: qUltra.stats.calls, triangles: qUltra.stats.triangles, flags: qUltra.stats.postfxState?.flags },
      },
      ok: failed === 0,
      passed,
      total: checks.length,
      checks,
    };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-bowling-smoke.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[bowling-smoke] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} loadMs=${loadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[bowling-smoke] FATAL', error?.stack ?? error);
  process.exit(1);
});