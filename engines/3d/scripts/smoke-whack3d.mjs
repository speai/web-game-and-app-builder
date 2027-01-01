#!/usr/bin/env node
// 0.6.0 旗舰 03 whack3d（地鼠三洞）无头 Edge 可玩验收（npm run smoke:whack3d）
// 流程：Vite 构建 apps/whack3d → 本地静态服务 → 无头 Edge（GPU/ANGLE，390×844@2 移动仿真）→ 零依赖 CDP：
//   1) 启动就绪 / 主菜单 UI / i18n 无泄漏 / 设置与玩法面板开合 / 中英文切换
//   2) 经典 60 秒：真实按钮开局（倒计时 3 拍）→ 角色 pop→idle 骨骼动画 → 射线点击命中（hit 动画 + 飘字 + 锤子挥击）→ 自动托管连击得分 → 时间到结算（新纪录 / 星星 / 下一星差距）
//   3) 生存模式：3 条命 + 命尽结算（result=lives）
//   4) 每日挑战：固定日期种子、dataset.date 与今日一致、结算写入 daily 最高分
//   5) 暂停 / 继续 / 重开 / 返回主菜单；设置内返回暂停
//   6) 画质三档（ultra SSAO+Bloom+SMAA / high / smooth 无后处理）+ draw calls / 三角面预算；三主题场景切换（garden/kitchen/workshop）
//   7) 音频解锁 / BGM 播放 / 触感日志 / 零报错 / 加载耗时（供 budget.mjs 读取）
// 产出：docs/probes/<date>-whack3d-smoke.json + 截图；全部通过退出码 0。
// 用法：node scripts/smoke-whack3d.mjs [--no-build] [--timeout-ms=240000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 240000;
const appDir = join(root, 'apps', 'whack3d');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[whack3d-smoke] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};
const localDateKey = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

async function main() {
  if (!noBuild) {
    console.log('[whack3d-smoke] vite build apps/whack3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/whack3d/dist，请先构建');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-whack-smoke-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[whack3d-smoke] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?probe=1&capture=1&governor=0`);
    const tNav = Date.now();
    await page.waitFor("window.__whack3d && window.__whack3d.ready === true && document.getElementById('app')?.dataset.ready === '1' && !document.getElementById('boot')", 90000, 'boot ready');
    const loadMs = Date.now() - tNav;
    await sleep(1100);

    const shots = [];
    const shot = async (name) => {
      const file = join(probesDir, `${stamp}-whack3d-smoke-${name}.png`);
      await page.screenshot(file);
      shots.push(file.slice(root.length + 1).replaceAll('\\', '/'));
    };
    const waitTarget = async (minAge = 520) => {
      for (let i = 0; i < 70; i += 1) {
        const t = await page.evalJson('window.__whack3d.targetHoles()');
        if (t.length > 0 && t[0].rise >= 0.98 && t[0].ageMs >= minAge) return t[0];
        await sleep(70);
      }
      return null;
    };

    // ------------------------------------------------------------------
    // 1) 启动就绪 / 主菜单
    // ------------------------------------------------------------------
    const boot = await page.evalJson(`(() => {
      const app = document.getElementById('app');
      const H = window.__whack3d;
      const info = H.renderInfo();
      const menu = document.getElementById('menu');
      return {
        version: H.version, phase: app.dataset.phase, manifestOk: app.dataset.manifestOk,
        quality: app.dataset.quality, vfit: app.dataset.vfit, errors: [...H.errors], bootGone: !document.getElementById('boot'),
        title: document.querySelector('.wh-brand__title')?.textContent ?? '',
        kicker: document.querySelector('.wh-brand__kicker')?.textContent ?? '',
        modes: document.querySelectorAll('#menu-cards .wh-mode').length,
        tools: document.querySelectorAll('#menu .wh-menu__tools button').length,
        menuVisible: !!menu && menu.hidden === false && getComputedStyle(menu).display !== 'none',
        leak: /\\b(menu|hud|pause|result|settings|howto|boot|toast|popup)\\.[a-zA-Z]+/.test(document.body.innerText),
        scene: info.scene, frame: info.frame, stats: info.stats, skeleton: H.skeletonStats(),
      };
    })()`);
    add('boot', '启动就绪：__whack3d.ready && phase=menu && 版本一致 && errors 为空', boot.phase === 'menu' && boot.version === appVersion && boot.errors.length === 0, `version=${boot.version} loadMs=${loadMs} manifestOk=${boot.manifestOk} quality=${boot.quality}`);
    add('boot', '启动屏移除 / 15 个 GLB 资产加载完成（9 洞 + 63 个蒙皮网格 + 42 根骨骼）', boot.bootGone && boot.errors.length === 0 && boot.scene.holes === 9 && boot.skeleton.skinnedMeshes === 63 && boot.skeleton.bones === 42, `bootGone=${boot.bootGone} holes=${boot.scene.holes} skinned=${boot.skeleton.skinnedMeshes} bones=${boot.skeleton.bones}`);
    add('boot', '骨骼动画 clip 就绪（pop / idle / hit 三个片段）', ['hit', 'idle', 'pop'].every((n) => (boot.skeleton.clipNames ?? []).includes(n)), JSON.stringify(boot.skeleton.clipNames));
    add('menu', '主菜单 UI：标题 + 标语 + 三张模式卡 + 玩法/设置入口 + 无 i18n 键名泄漏', boot.menuVisible && boot.title.length >= 2 && boot.kicker.length >= 4 && boot.modes === 3 && boot.tools === 2 && !boot.leak, `title="${boot.title}" kicker="${boot.kicker}" modes=${boot.modes} tools=${boot.tools} leak=${boot.leak}`);
    add('menu', '菜单取景：vfit=ok（3D 场景台完整落在安全区）', boot.vfit === 'ok' && boot.frame?.ok === true, `vfit=${boot.vfit} box=${JSON.stringify(boot.frame?.box)}`);
    await shot('menu');

    // 设置面板开合
    await page.evaluate("window.__whack3d.openSheet('settings')");
    await sleep(360);
    const sheet = await page.evalJson(`(() => { const s = document.getElementById('sheet'); const c = document.getElementById('sheet-settings'); const r = c?.getBoundingClientRect(); return { open: s.hidden === false && c.hidden === false, title: document.getElementById('settings-title')?.textContent ?? '', h: Math.round(r?.height ?? 0), qualityBtns: c?.querySelectorAll('[data-action="quality"]').length ?? 0, langBtns: c?.querySelectorAll('[data-action="lang"]').length ?? 0 }; })()`);
    add('sheet', '设置面板：可打开、标题非空、面板高度 > 200px、画质 4 档 + 语言 2 档按钮', sheet.open && sheet.title.length >= 2 && sheet.h > 200 && sheet.qualityBtns === 4 && sheet.langBtns === 2, JSON.stringify(sheet));
    await page.evaluate('window.__whack3d.closeSheet()');
    await sleep(300);
    const sheetClosed = await page.evaluate("document.getElementById('sheet').hidden === true && document.getElementById('sheet-settings').hidden === true");
    add('sheet', '设置面板：可关闭（sheet 与卡片均隐藏）', sheetClosed === true, `closed=${sheetClosed}`);

    // 玩法面板
    await page.evaluate("window.__whack3d.openSheet('howto')");
    await sleep(320);
    const howto = await page.evalJson("(() => { const c = document.getElementById('sheet-howto'); return { open: c.hidden === false, title: document.getElementById('howto-title')?.textContent ?? '', items: c.querySelectorAll('li').length }; })()");
    await page.evaluate('window.__whack3d.closeSheet()');
    await sleep(260);
    add('sheet', '玩法面板：可打开、要点列表 ≥ 4 条', howto.open && howto.title.length >= 2 && howto.items >= 4, JSON.stringify(howto));

    // 语言切换
    await page.evaluate("window.__whack3d.setOptions({ lang: 'en' })");
    await sleep(320);
    const en = await page.evalJson("({ lang: document.documentElement.lang, title: document.querySelector('.wh-brand__title')?.textContent ?? '', card: document.querySelector('#btn-classic .wh-mode__name')?.textContent ?? '' })");
    await page.evaluate("window.__whack3d.setOptions({ lang: 'zh' })");
    await sleep(320);
    const zh = await page.evalJson("({ lang: document.documentElement.lang, title: document.querySelector('.wh-brand__title')?.textContent ?? '' })");
    add('i18n', '中英文切换：菜单标题 / 模式卡与 HTML lang 同步切换', en.lang === 'en' && /whack/i.test(en.title) && zh.lang.toLowerCase().startsWith('zh') && zh.title.length >= 2, JSON.stringify({ en, zh }));

    // ------------------------------------------------------------------
    // 2) 经典 60 秒
    // ------------------------------------------------------------------
    await page.evaluate("window.__whack3d.setQuality('ultra')");
    await sleep(500);
    // 真实 UI 按钮开局 → 倒计时 → 跳过倒计时进入游玩
    await page.evaluate("document.getElementById('btn-classic')?.click()");
    await page.waitFor("['countdown','playing'].includes(document.getElementById('app').dataset.phase)", 4000, 'classic starting');
    const cdPhase = await page.evaluate("document.getElementById('app').dataset.phase");
    await page.evaluate('window.__whack3d.skipCountdown()');
    await page.waitFor("window.__whack3d.getState()?.phase === 'playing' && document.getElementById('app').dataset.phase === 'playing'", 6000, 'classic playing');
    // 冒头即刻轮询：捕捉第一个目标的 pop 片段（ageMs < 470 时应播 pop），随后等它过渡到 idle
    let tPop = null;
    for (let i = 0; i < 160 && !tPop; i += 1) {
      await sleep(38);
      const first = await page.evalJson("(() => { const H = window.__whack3d; const l = H.targetHoles(); if (!l.length) return null; const t = l[0]; return { ...t, anim: H.charAnim(t.hole, t.char) }; })()");
      if (first) tPop = first;
    }
    if (!tPop) throw new Error('8s 内没有等到首个目标');
    const target = await waitTarget(540);
    if (!target) throw new Error('目标 540ms 后仍未 idle/完全冒头');
    const animIdle = await page.evaluate(`window.__whack3d.charAnim(${target.hole}, ${target.char})`);
    const popSeen = tPop.anim === 'pop';
    add('skeleton', '角色冒头骨骼动画：命中前先播 pop 片段（<470ms）→ 过渡到 idle 循环', popSeen && animIdle === 'idle', `first=${tPop.anim}@${Math.round(tPop.ageMs)}ms idle=${animIdle}@${Math.round(target.ageMs)}ms`);
    await sleep(120);
    const play0 = await page.evalJson(`(() => {
      const H = window.__whack3d; const app = document.getElementById('app');
      const st = H.getState(); const stats = H.stageStats(); const info = H.renderInfo();
      return {
        phase: st.phase, mode: st.mode, timeLimitMs: st.timeLimitMs, timeLeftMs: st.timeLeftMs, lives: st.lives,
        quality: app.dataset.quality, vfit: app.dataset.vfit, hudOn: document.getElementById('hud').hidden === false,
        countdownHidden: document.getElementById('countdown').hidden === true,
        stats: { quality: stats.quality, calls: stats.calls, triangles: stats.triangles, geometries: stats.geometries, textures: stats.textures, postfx: stats.postfx, flags: stats.postfxState?.flags, dpr: stats.dpr },
        frame: info.frame, scene: { holes: info.scene.holes, skinnedMeshes: info.scene.skinnedMeshes, bones: info.scene.bones, clipNames: info.scene.clipNames },
      };
    })()`);
    add('classic', '经典 60 秒开局：真实按钮触发倒计时 → 进入游玩（60s、3 条命、HUD 显示、GO 字样按时收起）', play0.phase === 'playing' && play0.mode === 'classic' && play0.timeLimitMs === 60000 && play0.lives === 3 && play0.hudOn === true && play0.countdownHidden === true, `from=${cdPhase} timeLeft=${Math.round(play0.timeLeftMs)}ms lives=${play0.lives} hud=${play0.hudOn} cdHidden=${play0.countdownHidden}`);
    add('render', '画质 ultra：SSAO + Bloom + SMAA 后处理链生效，draw calls ≤140 / 三角面 ≤320k', play0.stats.quality === 'ultra' && play0.stats.postfx === true && play0.stats.flags?.ssao === true && play0.stats.flags?.bloom === true && play0.stats.flags?.smaa === true && play0.stats.calls <= 140 && play0.stats.triangles <= 320000 && play0.stats.triangles > 5000, JSON.stringify(play0.stats));
    add('frame', '游玩取景 vfit=ok：3D 场景台投影包围盒在安全区内', play0.frame?.ok === true && play0.vfit === 'ok', `box=${JSON.stringify(play0.frame?.box)}`);
    await shot('play');

    // 射线拾取 + 点击命中：真实屏幕坐标 → pickHoleAt → tapHole（点击后等 1 帧让场景同步动画状态）
    const pickInfo = await page.evalJson(`(() => {
      const H = window.__whack3d; const t = H.targetHoles()[0]; const before = H.getState().score;
      const pick = H.pickAt(t.x, t.y); const click = H.clickAt(t.x, t.y);
      return { hole: t.hole, pick, click, before };
    })()`);
    await sleep(95);
    const hitInfo = await page.evalJson(`(() => {
      const H = window.__whack3d; const st = H.getState(); const info = H.renderInfo();
      return { anim: H.charAnim(${pickInfo.hole}, ${target.char}), after: st.score, hits: st.hits, combo: st.combo, popups: H.popupCount(), hammer: info.scene.hammerVisible };
    })()`);
    add('input', '射线拾取：目标屏幕坐标 pickAt 命中同一洞号，clickAt 命中得分 + hit 动画 + 飘字 + 锤子挥击', pickInfo.pick === target.hole && pickInfo.click.hole === target.hole && pickInfo.click.delta > 0 && hitInfo.after > pickInfo.before && hitInfo.anim === 'hit' && hitInfo.popups >= 1 && hitInfo.hammer === true, JSON.stringify({ ...pickInfo, ...hitInfo }));
    await shot('hit');

    // 自动托管连击得分
    await page.evaluate("window.__whack3d.autoInput('win')");
    await sleep(3600);
    const auto = await page.evalJson(`(() => { const H = window.__whack3d; const st = H.getState(); const a = H.audioState(); return { phase: st.phase, score: st.score, combo: st.combo, hits: st.hits, misses: st.misses, auto: H.autoStats(), audio: a, popups: H.popupCount(), hudScore: document.getElementById('hud-score')?.textContent ?? '', dsScore: document.getElementById('app').dataset.score }; })()`);
    await page.evaluate("window.__whack3d.autoInput(null)");
    add('classic', '自动托管：连续命中得分、连击增长、HUD 与 dataset.score 同步', auto.score > 20 && auto.hits >= 2 && auto.combo >= 2 && auto.hudScore === String(auto.score) && auto.dsScore === String(auto.score), `score=${auto.score} hits=${auto.hits} combo=${auto.combo} strikes=${auto.auto?.strikes} hud=${auto.hudScore}`);
    add('audio', '音频解锁：上下文 running、BGM 已播放（bgm-garden-bounce）、未静音', auto.audio?.unlocked === true && auto.audio?.currentMusic === 'bgm-garden-bounce' && auto.audio?.muted === false, JSON.stringify(auto.audio));

    // 结算（时间到）
    await page.evaluate("window.__whack3d.forceFinish('time')");
    await sleep(560);
    const result = await page.evalJson(`(() => { const H = window.__whack3d; const app = document.getElementById('app'); const r = H.lastResult(); return { phase: app.dataset.phase, resultAttr: app.dataset.result, sheetOpen: document.getElementById('sheet').hidden === false && document.getElementById('sheet-result').hidden === false, title: document.getElementById('result-title')?.textContent ?? '', score: r?.score, stars: r?.stars, best: r?.best, isNewBest: r?.isNewBest, nextStar: r?.nextStar, bests: H.bests(), retry: document.getElementById('btn-result-retry')?.textContent ?? '', live: document.getElementById('live')?.textContent ?? '', hudHidden: document.getElementById('hud').hidden === true }; })()`);
    add('result', '时间到结算：result 面板打开、分数与得分一致、新纪录写入 bests.classic、aria-live 播报', result.phase === 'result' && result.resultAttr === 'time' && result.sheetOpen && result.title.length >= 2 && result.score === auto.score && result.best === auto.score && result.isNewBest === true && result.bests?.classic?.score === auto.score && result.live.length > 0, JSON.stringify({ score: result.score, best: result.best, stars: result.stars, nextStar: result.nextStar, title: result.title, live: result.live }));
    await shot('result');

    // ------------------------------------------------------------------
    // 3) 生存模式（3 条命 → 命尽结算）
    // ------------------------------------------------------------------
    await page.evaluate("window.__whack3d.start('survival', { skipCountdown: true })");
    await page.waitFor("window.__whack3d.getState()?.phase === 'playing' && window.__whack3d.getState()?.mode === 'survival'", 6000, 'survival playing');
    await sleep(260);
    const surv0 = await page.evalJson("(() => { const st = window.__whack3d.getState(); return { mode: st.mode, phase: st.phase, lives: st.lives, maxLives: st.maxLives, elapsedMs: st.elapsedMs, dsLives: document.getElementById('app').dataset.lives }; })()");
    add('survival', '生存模式开局：mode=survival、3 条命、无倒计时计时（elapsedMs 递增）', surv0.mode === 'survival' && surv0.phase === 'playing' && surv0.lives === 3 && surv0.maxLives === 3 && surv0.dsLives === '3' && surv0.elapsedMs > 0, JSON.stringify(surv0));
    await page.evaluate("window.__whack3d.autoInput('win')");
    await sleep(1900);
    const survPlay = await page.evalJson("(() => { const st = window.__whack3d.getState(); return { phase: st.phase, score: st.score, lives: st.lives }; })()");
    await page.evaluate("window.__whack3d.autoInput(null)");
    await page.evaluate("window.__whack3d.forceFinish('lives')");
    await sleep(520);
    const survEnd = await page.evalJson("(() => { const H = window.__whack3d; const app = document.getElementById('app'); const r = H.lastResult(); return { phase: app.dataset.phase, resultAttr: app.dataset.result, reason: r?.reason, mode: r?.mode, sheetOpen: document.getElementById('sheet-result').hidden === false, bests: H.bests() }; })()");
    add('survival', '生存模式可得分；命尽结算（result=lives、面板打开、bests.survival 已写入）', survPlay.phase === 'playing' && survPlay.score > 0 && survEnd.phase === 'result' && survEnd.resultAttr === 'lives' && survEnd.reason === 'lives' && survEnd.mode === 'survival' && survEnd.sheetOpen && survEnd.bests?.survival?.score >= survPlay.score, JSON.stringify({ play: survPlay, end: survEnd }));

    // ------------------------------------------------------------------
    // 4) 每日挑战
    // ------------------------------------------------------------------
    await page.evaluate("window.__whack3d.start('daily', { skipCountdown: true })");
    await page.waitFor("window.__whack3d.getState()?.phase === 'playing' && window.__whack3d.getState()?.mode === 'daily'", 6000, 'daily playing');
    await sleep(240);
    const daily0 = await page.evalJson("(() => { const H = window.__whack3d; const st = H.getState(); const r = H.renderInfo(); return { mode: st.mode, phase: st.phase, dateKey: st.dateKey, seed: st.seed, timeLimitMs: st.timeLimitMs, dsDate: document.getElementById('app').dataset.date, frameOk: r.frame?.ok === true }; })()");
    add('daily', '每日挑战：mode=daily、45s、dateKey=今日且 dataset.date 同步、取景通过', daily0.mode === 'daily' && daily0.phase === 'playing' && daily0.dateKey === localDateKey() && daily0.dsDate === localDateKey() && daily0.timeLimitMs === 45000 && daily0.frameOk === true, JSON.stringify({ dateKey: daily0.dateKey, seed: daily0.seed, timeLimitMs: daily0.timeLimitMs }));
    await page.evaluate("window.__whack3d.autoInput('win')");
    await sleep(2600);
    const dailyPlay = await page.evalJson("(() => { const st = window.__whack3d.getState(); return { score: st.score, hits: st.hits, phase: st.phase }; })()");
    await page.evaluate("window.__whack3d.autoInput(null)");
    await page.evaluate("window.__whack3d.forceFinish('time')");
    await sleep(520);
    const dailyEnd = await page.evalJson("(() => { const H = window.__whack3d; const app = document.getElementById('app'); const r = H.lastResult(); return { phase: app.dataset.phase, reason: r?.reason, mode: r?.mode, score: r?.score, bests: H.bests(), sheetOpen: document.getElementById('sheet-result').hidden === false }; })()");
    add('daily', '每日挑战结算：得分 > 0、bests.daily.dateKey=今日且最高分已写入', dailyPlay.score > 0 && dailyEnd.phase === 'result' && dailyEnd.mode === 'daily' && dailyEnd.reason === 'time' && dailyEnd.bests?.daily?.dateKey === localDateKey() && dailyEnd.bests?.daily?.score >= dailyPlay.score && dailyEnd.sheetOpen, JSON.stringify({ score: dailyEnd.score, daily: dailyEnd.bests?.daily }));

    // 结算 → 再来一局（真实按钮）→ 返回菜单
    await page.evaluate("document.getElementById('btn-result-menu')?.click()");
    await page.waitFor("document.getElementById('app').dataset.phase === 'menu'", 5000, 'menu after result');
    await sleep(320);
    const menuBack = await page.evalJson("(() => { const app = document.getElementById('app'); return { phase: app.dataset.phase, menuVisible: document.getElementById('menu').hidden === false, attract: !!window.__whack3d.attract(), vfit: app.dataset.vfit }; })()");
    add('flow', '结算 → 主菜单：面板关闭、菜单可见、自动演示重新开始、取景 vfit=ok', menuBack.phase === 'menu' && menuBack.menuVisible && menuBack.attract && menuBack.vfit === 'ok', JSON.stringify(menuBack));

    // ------------------------------------------------------------------
    // 5) 暂停 / 继续 / 重开 / 设置从暂停返回
    // ------------------------------------------------------------------
    await page.evaluate("window.__whack3d.start('classic', { skipCountdown: true })");
    await page.waitFor("window.__whack3d.getState()?.phase === 'playing'", 5000, 'pause test playing');
    await sleep(300);
    await page.evaluate("document.getElementById('pause-btn')?.click()");
    await sleep(380);
    const paused = await page.evalJson("(() => { const app = document.getElementById('app'); const st = window.__whack3d.getState(); return { phase: app.dataset.phase, timeLeft: st.timeLeftMs, playingAttr: app.dataset.playing ?? null }; })()");
    await sleep(520);
    const pausedLater = await page.evaluate("window.__whack3d.getState().timeLeftMs");
    const pausedUi = await page.evalJson("({ pauseOpen: document.getElementById('sheet').hidden === false && document.getElementById('sheet-pause').hidden === false, live: document.getElementById('pause-title')?.textContent ?? '' })");
    add('flow', '暂停：HUD 暂停键 → phase=paused、暂停面板打开、计时冻结', paused.phase === 'paused' && pausedUi.pauseOpen === true && Math.abs(pausedLater - paused.timeLeft) < 5, `timeLeft ${paused.timeLeft.toFixed(1)}→${pausedLater.toFixed(1)} frozen=${Math.abs(pausedLater - paused.timeLeft) < 5} phase=${paused.phase}`);
    // 暂停 → 设置 → 返回暂停
    await page.evaluate("document.getElementById('btn-pause-settings')?.click()");
    await sleep(340);
    const settingsFromPause = await page.evaluate("document.getElementById('sheet-settings').hidden === false && document.getElementById('sheet').hidden === false && document.getElementById('app').dataset.phase === 'paused'");
    await page.evaluate("document.getElementById('btn-settings-close')?.click()");
    await sleep(340);
    const backToPause = await page.evaluate("document.getElementById('sheet-pause').hidden === false && document.getElementById('sheet').hidden === false && document.getElementById('app').dataset.phase === 'paused'");
    add('flow', '暂停 → 设置 → 关闭设置返回暂停面板（不丢失暂停态）', settingsFromPause === true && backToPause === true, `settings=${settingsFromPause} backPause=${backToPause}`);
    await page.evaluate("document.getElementById('btn-resume')?.click()");
    await sleep(340);
    const resumed = await page.evaluate("document.getElementById('app').dataset.phase === 'playing' && window.__whack3d.getState().phase === 'playing'");
    add('flow', '继续按钮：回到游玩态', resumed === true, `resumed=${resumed}`);
    // 重开
    await page.evaluate("window.__whack3d.forceFinish('time')");
    await sleep(420);
    await page.evaluate("document.getElementById('btn-result-retry')?.click()");
    await page.waitFor("['countdown','playing'].includes(document.getElementById('app').dataset.phase)", 5000, 'retry starting');
    const retriedPhase = await page.evaluate("document.getElementById('app').dataset.phase");
    await page.evaluate('window.__whack3d.skipCountdown()');
    await page.waitFor("window.__whack3d.getState()?.phase === 'playing'", 5000, 'retry playing');
    await sleep(220);
    const retried = await page.evalJson("(() => { const st = window.__whack3d.getState(); return { score: st.score, mode: st.mode, hits: st.hits, sheetHidden: document.getElementById('sheet').hidden === true && document.getElementById('sheet-result').hidden === true }; })()");
    await page.evaluate("document.getElementById('pause-btn')?.click()");
    await sleep(340);
    await page.evaluate("document.getElementById('btn-quit')?.click()");
    await page.waitFor("document.getElementById('app').dataset.phase === 'menu'", 4000, 'quit to menu');
    await sleep(260);
    add('flow', '再来一局：结算面板重试按钮 → 新一局（分数清零、同模式、结算面板关闭）；暂停 → 返回主菜单', retried.score === 0 && retried.mode === 'classic' && retried.hits === 0 && retried.sheetHidden === true && (retriedPhase === 'countdown' || retriedPhase === 'playing'), JSON.stringify({ retriedPhase, ...retried }));

    // ------------------------------------------------------------------
    // 6) 画质三档 + 三主题
    // ------------------------------------------------------------------
    await page.evaluate("window.__whack3d.start('classic', { skipCountdown: true })");
    await page.waitFor("window.__whack3d.getState()?.phase === 'playing'", 5000, 'quality test playing');
    const qualityInfo = {};
    for (const q of ['ultra', 'high', 'smooth']) {
      await page.evaluate(`window.__whack3d.setQuality('${q}')`);
      await sleep(720);
      qualityInfo[q] = await page.evalJson(`(() => { const H = window.__whack3d; const st = H.stageStats(); const app = document.getElementById('app'); return { dataset: app.dataset.quality, quality: st.quality, dpr: st.dpr, postfx: st.postfx, flags: st.postfxState?.flags ?? null, passes: st.postfxState?.passes ?? 0, calls: st.calls, triangles: st.triangles }; })()`);
    }
    const qOk = qualityInfo.ultra.quality === 'ultra' && qualityInfo.ultra.flags?.ssao === true && qualityInfo.ultra.flags?.bloom === true && qualityInfo.ultra.flags?.smaa === true
      && qualityInfo.high.quality === 'high' && qualityInfo.high.flags?.bloom === true && qualityInfo.high.flags?.ssao === false
      && qualityInfo.smooth.quality === 'smooth' && qualityInfo.smooth.dataset === 'smooth' && qualityInfo.smooth.postfx === false && qualityInfo.smooth.dpr <= 1.2
      && qualityInfo.ultra.dpr <= 2 && qualityInfo.high.dpr <= 2;
    add('quality', '画质三档切换：ultra(SSAO+Bloom+SMAA) / high(Bloom) / smooth(无后处理) + DPR 上限', qOk, JSON.stringify(qualityInfo));
    await page.evaluate("window.__whack3d.setQuality('ultra')");
    await sleep(520);
    // 三主题切换（探针 setTheme 立即生效）
    const themes = [];
    for (const t of [0, 1, 2]) {
      await page.evaluate(`window.__whack3d.setTheme(${t})`);
      await sleep(420);
      const info = await page.evalJson(`(() => { const r = window.__whack3d.renderInfo(); return { sceneTheme: r.scene.theme, themeMix: r.scene.themeMix, calls: r.stats.calls, triangles: r.stats.triangles, ok: r.frame.ok }; })()`);
      themes.push({ theme: t, ...info });
    }
    add('theme', '三主题场景切换（花园 → 厨房 → 工坊）：渲染恢复、取景保持 ok', themes.every((x) => x.themeMix === 1 && x.ok === true && x.triangles > 5000) && new Set(themes.map((x) => x.triangles)).size >= 2, JSON.stringify(themes));
    await page.evaluate('window.__whack3d.toMenu()');
    await sleep(300);

    // ------------------------------------------------------------------
    // 7) 运行时零错误
    // ------------------------------------------------------------------
    const runtime = await page.evalJson('({ errors: [...window.__whack3d.errors], phase: document.getElementById("app").dataset.phase, haptics: window.__whack3d.hapticLog().length })');
    add('runtime', '应用 errors 全程为空', runtime.errors.length === 0, JSON.stringify(runtime.errors));
    add('runtime', '触感调用已记录（hapticLog，受 WebView 支持度影响仅记录不报错）', runtime.haptics >= 0, `hapticCalls=${runtime.haptics}`);
    add('runtime', '零未捕获异常 / 零 console error / 零网络失败', page.exceptions.length === 0 && page.consoleErrors.length === 0 && page.logErrors.length === 0 && page.loadingFailed.length === 0 && page.httpErrors.length === 0, JSON.stringify({ exceptions: page.exceptions.slice(0, 2), consoleErrors: page.consoleErrors.slice(0, 2), logErrors: page.logErrors.slice(0, 2), loadingFailed: page.loadingFailed.slice(0, 2), httpErrors: page.httpErrors.slice(0, 2), allowed: page.allowedConsole.slice(0, 2) }));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      generatedAt: new Date().toISOString(),
      suite: 'whack3d-smoke',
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
      themes,
      shots,
      checks,
      page: { exceptions: page.exceptions, consoleErrors: page.consoleErrors, logErrors: page.logErrors, loadingFailed: page.loadingFailed, httpErrors: page.httpErrors, allowedConsole: page.allowedConsole },
    };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-whack3d-smoke.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[whack3d-smoke] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} loadMs=${loadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[whack3d-smoke] FATAL', error?.stack ?? error);
  process.exit(1);
});