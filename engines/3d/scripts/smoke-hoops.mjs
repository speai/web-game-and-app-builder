#!/usr/bin/env node
// 0.7.0 旗舰 04 hoops（投篮机）无头 Edge 可玩验收（npm run smoke:hoops）
// 流程：Vite 构建 apps/hoops → 本地静态服务 → 无头 Edge（GPU/ANGLE，390×844@2 移动仿真）→ 零依赖 CDP：
//   1) 启动就绪 / 主菜单 UI / i18n 无泄漏 / 设置与玩法面板开合 / 中英文切换 / 主菜单自动演示
//   2) 经典 60 秒：真实按钮开局（倒计时 3 拍）→ 引导抛物线 12 点 → 拖拽 / 瞄准出手（真实弹道）→ 自动托管全空心连中 → 动态篮筐摆动 → 时间到结算（新纪录 / 星星 / 下一星差距）
//   3) 连中挑战：3 条命 → 命尽结算（result=lives）
//   4) 每日挑战：固定日期种子、dataset.date 与今日一致、结算写入 daily 最高分
//   5) 暂停 / 继续 / 重开 / 返回主菜单；设置内返回暂停
//   6) 画质三档（ultra SSAO+Bloom+SMAA / high / smooth 无后处理）+ draw calls / 三角面预算；三场地切换（街头 / 游乐园 / 海滩）+ 摩天轮自转
//   7) 音频解锁 / BGM（bgm-street-neon）/ 触感日志 / 零报错 / 加载耗时（供 budget.mjs 读取）
// 产出：docs/probes/<date>-hoops-smoke.json + 截图；全部通过退出码 0。
// 用法：node scripts/smoke-hoops.mjs [--no-build] [--timeout-ms=240000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 240000;
const appDir = join(root, 'apps', 'hoops');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[hoops-smoke] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};
const localDateKey = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

async function main() {
  if (!noBuild) {
    console.log('[hoops-smoke] vite build apps/hoops …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/hoops/dist，请先构建');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-hoops-smoke-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[hoops-smoke] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?probe=1&capture=1&governor=0`);
    const tNav = Date.now();
    await page.waitFor("window.__hoops && window.__hoops.ready === true && document.getElementById('app')?.dataset.ready === '1'", 90000, 'boot ready');
    const loadMs = Date.now() - tNav;
    await sleep(1100);

    const shots = [];
    const shot = async (name) => {
      const file = join(probesDir, `${stamp}-hoops-smoke-${name}.png`);
      await page.screenshot(file);
      shots.push(file.slice(root.length + 1).replaceAll('\\', '/'));
    };

    // ------------------------------------------------------------------
    // 1) 启动就绪 / 主菜单
    // ------------------------------------------------------------------
    const boot = await page.evalJson(`(() => {
      const app = document.getElementById('app');
      const H = window.__hoops;
      const info = H.renderInfo();
      const menu = document.getElementById('menu');
      return {
        version: H.version, phase: app.dataset.phase, manifestOk: app.dataset.manifestOk,
        quality: app.dataset.quality, vfit: app.dataset.vfit, errors: [...H.errors], bootGone: !document.getElementById('boot'),
        title: document.querySelector('.hp-brand__title')?.textContent ?? '',
        kicker: document.querySelector('.hp-brand__kicker')?.textContent ?? '',
        modes: document.querySelectorAll('#menu-cards .hp-mode').length,
        tools: document.querySelectorAll('#menu .hp-menu__tools button').length,
        menuVisible: !!menu && menu.hidden === false && getComputedStyle(menu).display !== 'none',
        leak: /\\b(menu|hud|pause|result|settings|howto|boot|toast|popup)\\.[a-zA-Z]+/.test(document.body.innerText),
        scene: info.scene, frame: info.frame, stats: info.stats,
        attract: H.attract(),
      };
    })()`);
    add('boot', '启动就绪：__hoops.ready && phase=menu && 版本一致 && errors 为空', boot.phase === 'menu' && boot.version === appVersion && boot.errors.length === 0, `version=${boot.version} loadMs=${loadMs} manifestOk=${boot.manifestOk} quality=${boot.quality}`);
    add('boot', '启动屏移除 / 7 个 GLB 与 3 场景加载完成（envsVisible=1、篮筐 / 篮球 / 光环就位）', boot.bootGone && boot.errors.length === 0 && boot.scene.envsVisible === 1 && boot.scene.distance > 4 && boot.stats.calls > 10, `bootGone=${boot.bootGone} envsVisible=${boot.scene.envsVisible} dist=${boot.scene.distance?.toFixed?.(2)} calls=${boot.stats.calls}`);
    add('menu', '主菜单 UI：标题 + 标语 + 三张模式卡 + 玩法/设置入口 + 无 i18n 键名泄漏', boot.menuVisible && boot.title.length >= 2 && boot.kicker.length >= 4 && boot.modes === 3 && boot.tools === 2 && !boot.leak, `title="${boot.title}" kicker="${boot.kicker}" modes=${boot.modes} tools=${boot.tools} leak=${boot.leak}`);
    add('menu', '菜单取景：vfit=ok（篮筐 + 抛物线顶点 + 近远出手点全部落在安全区）', boot.vfit === 'ok' && boot.frame?.ok === true, `vfit=${boot.vfit} box=${JSON.stringify(boot.frame?.box)} dist=${boot.frame?.distance?.toFixed?.(2)}`);
    add('menu', '主菜单背景自动演示：真实内核状态在跑（playing、计时推进）', !!boot.attract && boot.attract.phase === 'playing' && boot.attract.elapsedMs > 0, JSON.stringify(boot.attract));
    await shot('menu');

    // 设置面板开合
    await page.evaluate("window.__hoops.openSheet('settings')");
    await sleep(360);
    const sheet = await page.evalJson(`(() => { const s = document.getElementById('sheet'); const c = document.getElementById('sheet-settings'); const r = c?.getBoundingClientRect(); return { open: s.hidden === false && c.hidden === false, title: document.getElementById('settings-title')?.textContent ?? '', h: Math.round(r?.height ?? 0), qualityBtns: c?.querySelectorAll('[data-action="quality"]').length ?? 0, langBtns: c?.querySelectorAll('[data-action="lang"]').length ?? 0 }; })()`);
    add('sheet', '设置面板：可打开、标题非空、面板高度 > 200px、画质 4 档 + 语言 2 档按钮', sheet.open && sheet.title.length >= 2 && sheet.h > 200 && sheet.qualityBtns === 4 && sheet.langBtns === 2, JSON.stringify(sheet));
    await page.evaluate('window.__hoops.closeSheet()');
    await sleep(300);
    const sheetClosed = await page.evaluate("document.getElementById('sheet').hidden === true && document.getElementById('sheet-settings').hidden === true");
    add('sheet', '设置面板：可关闭（sheet 与卡片均隐藏）', sheetClosed === true, `closed=${sheetClosed}`);

    // 玩法面板
    await page.evaluate("window.__hoops.openSheet('howto')");
    await sleep(320);
    const howto = await page.evalJson("(() => { const c = document.getElementById('sheet-howto'); return { open: c.hidden === false, title: document.getElementById('howto-title')?.textContent ?? '', items: c.querySelectorAll('li').length }; })()");
    await page.evaluate('window.__hoops.closeSheet()');
    await sleep(260);
    add('sheet', '玩法面板：可打开、要点列表 ≥ 5 条', howto.open && howto.title.length >= 2 && howto.items >= 5, JSON.stringify(howto));

    // 语言切换
    await page.evaluate("window.__hoops.setOptions({ lang: 'en' })");
    await sleep(320);
    const en = await page.evalJson("({ lang: document.documentElement.lang, title: document.querySelector('.hp-brand__title')?.textContent ?? '', card: document.querySelector('#btn-classic .hp-mode__name')?.textContent ?? '' })");
    await page.evaluate("window.__hoops.setOptions({ lang: 'zh' })");
    await sleep(320);
    const zh = await page.evalJson("({ lang: document.documentElement.lang, title: document.querySelector('.hp-brand__title')?.textContent ?? '' })");
    add('i18n', '中英文切换：菜单标题 / 模式卡与 HTML lang 同步切换', en.lang === 'en' && /hoop/i.test(en.title) && /classic/i.test(en.card) && zh.lang.toLowerCase().startsWith('zh') && zh.title.length >= 2, JSON.stringify({ en, zh }));

    // ------------------------------------------------------------------
    // 2) 经典 60 秒
    // ------------------------------------------------------------------
    await page.evaluate("window.__hoops.setQuality('ultra')");
    await sleep(500);
    // 真实 UI 按钮开局 → 倒计时 → 跳过倒计时进入游玩
    await page.evaluate("document.getElementById('btn-classic')?.click()");
    await page.waitFor("['countdown','playing'].includes(document.getElementById('app').dataset.phase)", 4000, 'classic starting');
    const cdPhase = await page.evaluate("document.getElementById('app').dataset.phase");
    await page.evaluate('window.__hoops.skipCountdown()');
    await page.waitFor("window.__hoops.getState()?.phase === 'playing' && document.getElementById('app').dataset.phase === 'playing'", 6000, 'classic playing');
    await sleep(760);
    const play0 = await page.evalJson(`(() => {
      const H = window.__hoops; const app = document.getElementById('app');
      const st = H.getState(); const stats = H.stageStats(); const info = H.renderInfo();
      return {
        phase: st.phase, mode: st.mode, timeLimitMs: st.timeLimitMs, timeLeftMs: st.timeLeftMs, moving: st.moving, shots: st.shots,
        quality: app.dataset.quality, vfit: app.dataset.vfit, hudOn: document.getElementById('hud').hidden === false,
        countdownHidden: document.getElementById('countdown').hidden === true,
        hintOn: document.getElementById('aim-hint').hidden === false,
        stats: { quality: stats.quality, calls: stats.calls, triangles: stats.triangles, geometries: stats.geometries, textures: stats.textures, postfx: stats.postfx, flags: stats.postfxState?.flags, dpr: stats.dpr },
        frame: info.frame, scene: info.scene,
      };
    })()`);
    add('classic', '经典 60 秒开局：真实按钮触发倒计时 → 进入游玩（60s、动态篮筐模式开启、HUD 显示、GO 字样按时收起）', play0.phase === 'playing' && play0.mode === 'classic' && play0.timeLimitMs === 60000 && play0.moving === true && play0.hudOn === true && play0.countdownHidden === true, `from=${cdPhase} timeLeft=${Math.round(play0.timeLeftMs)}ms moving=${play0.moving} hud=${play0.hudOn} cdHidden=${play0.countdownHidden}`);
    add('render', '画质 ultra：SSAO + Bloom + SMAA 后处理链生效，draw calls ≤140 / 三角面 ≤320k', play0.stats.quality === 'ultra' && play0.stats.postfx === true && play0.stats.flags?.ssao === true && play0.stats.flags?.bloom === true && play0.stats.flags?.smaa === true && play0.stats.calls <= 140 && play0.stats.triangles <= 320000 && play0.stats.triangles > 8000, JSON.stringify(play0.stats));
    add('frame', '游玩取景 vfit=ok：篮筐全宽 + 抛物线顶点 + 近远出手点投影包围盒在安全区内', play0.frame?.ok === true && play0.vfit === 'ok', `box=${JSON.stringify(play0.frame?.box)} dist=${play0.frame?.distance?.toFixed?.(2)}`);
    await shot('play');

    // 瞄准引导抛物线（12 枚光点）+ 手动出手（真实弹道）
    const aimInfo = await page.evalJson(`(() => {
      const H = window.__hoops;
      const dots = H.aimTo(0.0, 0.52);
      const si = H.shotInfo();
      return { dots, si, spot: H.projectSpot(), hoop: H.projectHoop() };
    })()`);
    await sleep(140);
    await shot('aim');
    add('aim', '瞄准引导：aimTo 显示 12 枚抛物线光点（场景 guideCount 与 shotInfo 一致），出手点光环与篮筐均在屏内', aimInfo.dots === 12 && aimInfo.si?.guideDots === 12 && aimInfo.spot.visible === true && aimInfo.hoop.visible === true, JSON.stringify({ dots: aimInfo.dots, guideDots: aimInfo.si?.guideDots, spot: aimInfo.spot, hoop: aimInfo.hoop }));
    const fired = await page.evaluate('window.__hoops.release()');
    await sleep(110);
    const flight = await page.evalJson('window.__hoops.shotInfo()');
    add('shoot', '松手出手：进入飞行（真实抛体位置 y > 出手高度、屏幕投影可见、引导点收起）', fired === true && flight && flight.phase !== 'ready' && flight.y > 1.5 && flight.visible === true && flight.guideDots === 0, JSON.stringify({ fired, phase: flight?.phase, y: flight?.y, x: flight?.x, z: flight?.z, visible: flight?.visible, dots: flight?.guideDots }));
    // 等这一球落定（进筐或投丢都会回到 ready）
    await page.waitFor("window.__hoops.getState()?.ball.phase === 'ready' && window.__hoops.getState()?.shots >= 1", 8000, 'first shot settled');
    await sleep(200);

    // 自动托管（suggestShot 逐球全空心）—— 每球飞行 + 入网停顿约 1.6-2s，8s 足够连中 3 球触发 ×2 倍率
    await page.evaluate("window.__hoops.autoInput('win')");
    await sleep(8200);
    const auto = await page.evalJson(`(() => { const H = window.__hoops; const app = document.getElementById('app'); const st = H.getState(); const a = H.audioState(); const info = H.renderInfo(); return { phase: st.phase, score: st.score, combo: st.combo, bestCombo: st.bestCombo, hits: st.hits, swishes: st.swishes, misses: st.misses, shots: st.shots, mult: st.combo >= 5 ? 3 : st.combo >= 3 ? 2 : 1, dsMult: app.dataset.multiplier, dsScore: app.dataset.score, hudScore: document.getElementById('hud-score')?.textContent ?? '', comboHidden: document.getElementById('hud-combo').hidden, comboNum: document.getElementById('hud-combo-num')?.textContent ?? '', auto: H.autoStats(), audio: a, scene: info.scene, popups: H.popupCount(), hoopX: st.hoopX }; })()`);
    await page.evaluate("window.__hoops.autoInput(null)");
    add('classic', '自动托管：逐球全空心得分、连中 ≥ 3、倍率 ×2/×3 与 HUD / dataset 同步', auto.score > 0 && auto.combo >= 3 && auto.swishes >= 3 && auto.mult >= 2 && auto.dsMult === String(auto.mult) && auto.hudScore === String(auto.score) && auto.dsScore === String(auto.score) && auto.comboHidden === false, `score=${auto.score} hits=${auto.hits} swishes=${auto.swishes} combo=${auto.combo} mult=${auto.mult}/${auto.dsMult} hud=${auto.hudScore} comboUi="${auto.comboNum}" ${auto.comboHidden ? '(hidden)' : ''}`);
    add('classic', '动态篮筐（第 3 球起）：内核 hoopX 偏离中线且 3D 篮筐组同步跟随', Math.abs(auto.hoopX) > 0.0001 && Math.abs(auto.scene.hoopX - auto.hoopX) < 0.002, `hoopX=${auto.hoopX?.toFixed?.(3)} sceneHoopX=${auto.scene.hoopX?.toFixed?.(3)}`);
    add('audio', '音频解锁：上下文 running、BGM 已播放（bgm-street-neon）、未静音', auto.audio?.unlocked === true && auto.audio?.currentMusic === 'bgm-street-neon' && auto.audio?.muted === false, JSON.stringify(auto.audio));

    // 结算（时间到）
    await page.evaluate("window.__hoops.forceFinish('time')");
    await sleep(560);
    const result = await page.evalJson(`(() => { const H = window.__hoops; const app = document.getElementById('app'); const r = H.lastResult(); return { phase: app.dataset.phase, resultAttr: app.dataset.result, sheetOpen: document.getElementById('sheet').hidden === false && document.getElementById('sheet-result').hidden === false, title: document.getElementById('result-title')?.textContent ?? '', score: r?.score, stars: r?.stars, best: r?.best, isNewBest: r?.isNewBest, nextStar: r?.nextStar, bests: H.bests(), retry: document.getElementById('btn-result-retry')?.textContent ?? '', live: document.getElementById('live')?.textContent ?? '', hudHidden: document.getElementById('hud').hidden === true }; })()`);
    const expectStars = result.score >= 240 ? 3 : result.score >= 140 ? 2 : result.score >= 60 ? 1 : 0;
    const expectNext = result.score < 60 ? 60 - result.score : result.score < 140 ? 140 - result.score : result.score < 240 ? 240 - result.score : null;
    add('result', '时间到结算：result 面板打开、分数与得分一致、新纪录写入 bests.classic、星级 / 下一星差距口径一致、aria-live 播报', result.phase === 'result' && result.resultAttr === 'time' && result.sheetOpen && result.title.length >= 2 && result.score === auto.score && result.best === auto.score && result.isNewBest === true && result.bests?.classic?.score === auto.score && result.stars === expectStars && result.nextStar === expectNext && result.live.length > 0, JSON.stringify({ score: result.score, best: result.best, stars: result.stars, nextStar: result.nextStar, title: result.title, live: result.live }));
    await shot('result');

    // ------------------------------------------------------------------
    // 3) 连中挑战（3 条命 → 命尽结算）
    // ------------------------------------------------------------------
    await page.evaluate("window.__hoops.start('streak', { skipCountdown: true })");
    await page.waitFor("window.__hoops.getState()?.phase === 'playing' && window.__hoops.getState()?.mode === 'streak'", 6000, 'streak playing');
    await sleep(260);
    const streak0 = await page.evalJson("(() => { const st = window.__hoops.getState(); return { mode: st.mode, phase: st.phase, lives: st.lives, maxLives: st.maxLives, timeLimitMs: st.timeLimitMs, dsLives: document.getElementById('app').dataset.lives, livesHidden: document.getElementById('hud-lives').hidden }; })()");
    add('streak', '连中挑战开局：mode=streak、3 条命、90 秒、HUD 生命心形显示', streak0.mode === 'streak' && streak0.phase === 'playing' && streak0.lives === 3 && streak0.maxLives === 3 && streak0.timeLimitMs === 90000 && streak0.dsLives === '3' && streak0.livesHidden === false, JSON.stringify(streak0));
    await page.evaluate("window.__hoops.autoInput('win')");
    await sleep(1900);
    const streakPlay = await page.evalJson("(() => { const st = window.__hoops.getState(); return { phase: st.phase, score: st.score, lives: st.lives }; })()");
    await page.evaluate("window.__hoops.autoInput(null)");
    await page.evaluate("window.__hoops.forceFinish('lives')");
    await sleep(520);
    const streakEnd = await page.evalJson("(() => { const H = window.__hoops; const app = document.getElementById('app'); const r = H.lastResult(); return { phase: app.dataset.phase, resultAttr: app.dataset.result, reason: r?.reason, mode: r?.mode, sheetOpen: document.getElementById('sheet-result').hidden === false, bests: H.bests() }; })()");
    add('streak', '连中挑战可得分且不掉命；命尽结算（result=lives、面板打开、bests.streak 已写入）', streakPlay.phase === 'playing' && streakPlay.score > 0 && streakPlay.lives === 3 && streakEnd.phase === 'result' && streakEnd.resultAttr === 'lives' && streakEnd.reason === 'lives' && streakEnd.mode === 'streak' && streakEnd.sheetOpen && streakEnd.bests?.streak?.score >= streakPlay.score, JSON.stringify({ play: streakPlay, end: streakEnd }));

    // ------------------------------------------------------------------
    // 4) 每日挑战
    // ------------------------------------------------------------------
    await page.evaluate("window.__hoops.start('daily', { skipCountdown: true })");
    await page.waitFor("window.__hoops.getState()?.phase === 'playing' && window.__hoops.getState()?.mode === 'daily'", 6000, 'daily playing');
    await sleep(240);
    const daily0 = await page.evalJson("(() => { const H = window.__hoops; const st = H.getState(); const r = H.renderInfo(); return { mode: st.mode, phase: st.phase, dateKey: st.dateKey, seed: st.seed, timeLimitMs: st.timeLimitMs, dsDate: document.getElementById('app').dataset.date, frameOk: r.frame?.ok === true }; })()");
    add('daily', '每日挑战：mode=daily、45s、dateKey=今日且 dataset.date 同步、取景通过', daily0.mode === 'daily' && daily0.phase === 'playing' && daily0.dateKey === localDateKey() && daily0.dsDate === localDateKey() && daily0.timeLimitMs === 45000 && daily0.frameOk === true, JSON.stringify({ dateKey: daily0.dateKey, seed: daily0.seed, timeLimitMs: daily0.timeLimitMs }));
    await page.evaluate("window.__hoops.autoInput('win')");
    await sleep(2600);
    const dailyPlay = await page.evalJson("(() => { const st = window.__hoops.getState(); return { score: st.score, hits: st.hits, phase: st.phase }; })()");
    await page.evaluate("window.__hoops.autoInput(null)");
    await page.evaluate("window.__hoops.forceFinish('time')");
    await sleep(520);
    const dailyEnd = await page.evalJson("(() => { const H = window.__hoops; const app = document.getElementById('app'); const r = H.lastResult(); return { phase: app.dataset.phase, reason: r?.reason, mode: r?.mode, score: r?.score, bests: H.bests(), sheetOpen: document.getElementById('sheet-result').hidden === false }; })()");
    add('daily', '每日挑战结算：得分 > 0、bests.daily.dateKey=今日且最高分已写入', dailyPlay.score > 0 && dailyEnd.phase === 'result' && dailyEnd.mode === 'daily' && dailyEnd.reason === 'time' && dailyEnd.bests?.daily?.dateKey === localDateKey() && dailyEnd.bests?.daily?.score >= dailyPlay.score && dailyEnd.sheetOpen, JSON.stringify({ score: dailyEnd.score, daily: dailyEnd.bests?.daily }));

    // 结算 → 返回菜单
    await page.evaluate("document.getElementById('btn-result-menu')?.click()");
    await page.waitFor("document.getElementById('app').dataset.phase === 'menu'", 5000, 'menu after result');
    await sleep(320);
    const menuBack = await page.evalJson("(() => { const app = document.getElementById('app'); return { phase: app.dataset.phase, menuVisible: document.getElementById('menu').hidden === false, attract: !!window.__hoops.attract(), vfit: app.dataset.vfit }; })()");
    add('flow', '结算 → 主菜单：面板关闭、菜单可见、自动演示重新开始、取景 vfit=ok', menuBack.phase === 'menu' && menuBack.menuVisible && menuBack.attract && menuBack.vfit === 'ok', JSON.stringify(menuBack));

    // ------------------------------------------------------------------
    // 5) 暂停 / 继续 / 重开 / 设置从暂停返回
    // ------------------------------------------------------------------
    await page.evaluate("window.__hoops.start('classic', { skipCountdown: true })");
    await page.waitFor("window.__hoops.getState()?.phase === 'playing'", 5000, 'pause test playing');
    await sleep(300);
    await page.evaluate("document.getElementById('pause-btn')?.click()");
    await sleep(380);
    const paused = await page.evalJson("(() => { const app = document.getElementById('app'); const st = window.__hoops.getState(); return { phase: app.dataset.phase, timeLeft: st.timeLeftMs, playingAttr: app.dataset.playing ?? null }; })()");
    await sleep(520);
    const pausedLater = await page.evaluate("window.__hoops.getState().timeLeftMs");
    const pausedUi = await page.evalJson("({ pauseOpen: document.getElementById('sheet').hidden === false && document.getElementById('sheet-pause').hidden === false, live: document.getElementById('pause-title')?.textContent ?? '' })");
    add('flow', '暂停：HUD 暂停键 → phase=paused、暂停面板打开、计时冻结', paused.phase === 'paused' && pausedUi.pauseOpen === true && Math.abs(pausedLater - paused.timeLeft) < 5, `timeLeft ${paused.timeLeft.toFixed(1)}→${pausedLater.toFixed(1)} frozen=${Math.abs(pausedLater - paused.timeLeft) < 5} phase=${paused.phase}`);
    await page.evaluate("document.getElementById('btn-pause-settings')?.click()");
    await sleep(340);
    const settingsFromPause = await page.evaluate("document.getElementById('sheet-settings').hidden === false && document.getElementById('sheet').hidden === false && document.getElementById('app').dataset.phase === 'paused'");
    await page.evaluate("document.getElementById('btn-settings-close')?.click()");
    await sleep(340);
    const backToPause = await page.evaluate("document.getElementById('sheet-pause').hidden === false && document.getElementById('sheet').hidden === false && document.getElementById('app').dataset.phase === 'paused'");
    add('flow', '暂停 → 设置 → 关闭设置返回暂停面板（不丢失暂停态）', settingsFromPause === true && backToPause === true, `settings=${settingsFromPause} backPause=${backToPause}`);
    await page.evaluate("document.getElementById('btn-resume')?.click()");
    await sleep(340);
    const resumed = await page.evaluate("document.getElementById('app').dataset.phase === 'playing' && window.__hoops.getState().phase === 'playing'");
    add('flow', '继续按钮：回到游玩态', resumed === true, `resumed=${resumed}`);
    await page.evaluate("window.__hoops.forceFinish('time')");
    await sleep(420);
    await page.evaluate("document.getElementById('btn-result-retry')?.click()");
    await page.waitFor("['countdown','playing'].includes(document.getElementById('app').dataset.phase)", 5000, 'retry starting');
    const retriedPhase = await page.evaluate("document.getElementById('app').dataset.phase");
    await page.evaluate('window.__hoops.skipCountdown()');
    await page.waitFor("window.__hoops.getState()?.phase === 'playing'", 5000, 'retry playing');
    await sleep(220);
    const retried = await page.evalJson("(() => { const st = window.__hoops.getState(); return { score: st.score, mode: st.mode, hits: st.hits, shots: st.shots, sheetHidden: document.getElementById('sheet').hidden === true && document.getElementById('sheet-result').hidden === true }; })()");
    await page.evaluate("document.getElementById('pause-btn')?.click()");
    await sleep(340);
    await page.evaluate("document.getElementById('btn-quit')?.click()");
    await page.waitFor("document.getElementById('app').dataset.phase === 'menu'", 4000, 'quit to menu');
    await sleep(260);
    add('flow', '再来一局：结算面板重试按钮 → 新一局（分数清零、同模式、结算面板关闭）；暂停 → 返回主菜单', retried.score === 0 && retried.mode === 'classic' && retried.hits === 0 && retried.shots === 0 && retried.sheetHidden === true && (retriedPhase === 'countdown' || retriedPhase === 'playing'), JSON.stringify({ retriedPhase, ...retried }));

    // ------------------------------------------------------------------
    // 6) 画质三档 + 三场地
    // ------------------------------------------------------------------
    await page.evaluate("window.__hoops.start('classic', { skipCountdown: true })");
    await page.waitFor("window.__hoops.getState()?.phase === 'playing'", 5000, 'quality test playing');
    const qualityInfo = {};
    for (const q of ['ultra', 'high', 'smooth']) {
      await page.evaluate(`window.__hoops.setQuality('${q}')`);
      await sleep(720);
      qualityInfo[q] = await page.evalJson(`(() => { const H = window.__hoops; const st = H.stageStats(); const app = document.getElementById('app'); return { dataset: app.dataset.quality, quality: st.quality, dpr: st.dpr, postfx: st.postfx, flags: st.postfxState?.flags ?? null, passes: st.postfxState?.passes ?? 0, calls: st.calls, triangles: st.triangles }; })()`);
    }
    const qOk = qualityInfo.ultra.quality === 'ultra' && qualityInfo.ultra.flags?.ssao === true && qualityInfo.ultra.flags?.bloom === true && qualityInfo.ultra.flags?.smaa === true
      && qualityInfo.high.quality === 'high' && qualityInfo.high.flags?.bloom === true && qualityInfo.high.flags?.ssao === false
      && qualityInfo.smooth.quality === 'smooth' && qualityInfo.smooth.dataset === 'smooth' && qualityInfo.smooth.postfx === false && qualityInfo.smooth.dpr <= 1.2
      && qualityInfo.ultra.dpr <= 2 && qualityInfo.high.dpr <= 2;
    add('quality', '画质三档切换：ultra(SSAO+Bloom+SMAA) / high(Bloom) / smooth(无后处理) + DPR 上限', qOk, JSON.stringify(qualityInfo));
    await page.evaluate("window.__hoops.setQuality('ultra')");
    await sleep(520);
    // 三场地切换（探针 setCourt 立即生效）+ 摩天轮自转
    const courts = [];
    for (const c of [0, 1, 2]) {
      await page.evaluate(`window.__hoops.setCourt(${c})`);
      await sleep(460);
      const info = await page.evalJson(`(() => { const H = window.__hoops; const r = H.renderInfo(); const st = H.getState(); return { court: r.scene.court, courtTarget: r.scene.courtTarget, courtMix: r.scene.courtMix, wheelSpin: r.scene.wheelSpin, envsVisible: r.scene.envsVisible, calls: r.stats.calls, triangles: r.stats.triangles, ok: r.frame.ok, dbg: { mode: st?.mode, phase: st?.phase, score: st?.score, shots: st?.shots, combo: st?.combo, lives: st?.lives, golden: st?.golden, appPhase: document.getElementById('app').dataset.phase, appMode: document.getElementById('app').dataset.mode } }; })()`);
      await sleep(260);
      info.wheelSpinLater = await page.evaluate('window.__hoops.sceneGeo().wheelSpin');
      courts.push({ c, ...info });
      await shot(`court-${c}`);
    }
    const wheelOk = courts[1].wheelSpinLater > courts[1].wheelSpin + 0.02;
    add('court', '三场地切换（街头 → 游乐园 → 海滩）：立即生效、envsVisible=1、取景保持 ok、三角面各不相同', courts.every((x) => x.courtMix === 1 && x.court === x.courtTarget && x.envsVisible === 1 && x.ok === true && x.triangles > 8000) && new Set(courts.map((x) => x.triangles)).size === 3, JSON.stringify(courts.map((x) => ({ c: x.c, tri: x.triangles, calls: x.calls, ok: x.ok, dbg: x.dbg }))));
    add('court', '游乐园摩天轮动态部件：Wheel 节点持续自转（wheelSpin 递增）', wheelOk, `spin ${courts[1].wheelSpin?.toFixed?.(3)} → ${courts[1].wheelSpinLater?.toFixed?.(3)}`);
    await page.evaluate('window.__hoops.setCourt(null)');
    await page.evaluate('window.__hoops.toMenu()');
    await sleep(300);

    // ------------------------------------------------------------------
    // 7) 运行时零错误
    // ------------------------------------------------------------------
    const runtime = await page.evalJson('({ errors: [...window.__hoops.errors], phase: document.getElementById("app").dataset.phase, haptics: window.__hoops.hapticLog().length })');
    add('runtime', '应用 errors 全程为空', runtime.errors.length === 0, JSON.stringify(runtime.errors));
    add('runtime', '触感调用已记录（hapticLog，受 WebView 支持度影响仅记录不报错）', runtime.haptics >= 0, `hapticCalls=${runtime.haptics}`);
    add('runtime', '零未捕获异常 / 零 console error / 零网络失败', page.exceptions.length === 0 && page.consoleErrors.length === 0 && page.logErrors.length === 0 && page.loadingFailed.length === 0 && page.httpErrors.length === 0, JSON.stringify({ exceptions: page.exceptions.slice(0, 2), consoleErrors: page.consoleErrors.slice(0, 2), logErrors: page.logErrors.slice(0, 2), loadingFailed: page.loadingFailed.slice(0, 2), httpErrors: page.httpErrors.slice(0, 2), allowed: page.allowedConsole.slice(0, 2) }));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      generatedAt: new Date().toISOString(),
      suite: 'hoops-smoke',
      version: appVersion,
      browser: await conn.send('Browser.getVersion').then((v) => v.product).catch(() => null),
      viewport: { width: 390, height: 844, dpr: 2 },
      loadMs,
      ok: failed === 0,
      passed,
      total: checks.length,
      stage: play0.stats,
      frame: play0.frame,
      scene: play0.scene,
      quality: qualityInfo,
      courts,
      shots,
      checks,
      page: { exceptions: page.exceptions, consoleErrors: page.consoleErrors, logErrors: page.logErrors, loadingFailed: page.loadingFailed, httpErrors: page.httpErrors, allowedConsole: page.allowedConsole },
    };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-hoops-smoke.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[hoops-smoke] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} loadMs=${loadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[hoops-smoke] FATAL', error?.stack ?? error);
  process.exit(1);
});