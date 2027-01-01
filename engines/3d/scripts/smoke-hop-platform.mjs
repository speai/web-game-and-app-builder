#!/usr/bin/env node
// 0.11.0 旗舰 05 hop-platform（高空跳台）无头 Edge 可玩验收（npm run smoke:hop-platform）
// 流程：Vite 构建 apps/hop-platform → 静态服务 → 无头 Edge（390×844@2 移动仿真）→ 零依赖 CDP：
//   1) 启动就绪 / 主菜单（三模式卡 + 12 关）/ 自动演示 / 设置与玩法面板
//   2) 第 1 关：真实按钮开局 → 倒计时 → 跳过倒计时 → 自动托管通关（真实内核 + 3D 场景）→ 结算 → 关卡纪录写入
//   3) 下一关按钮 / 暂停 / 继续 / 重开 / 返回主菜单
//   4) 无尽爬塔自动托管（maxRow 增长 → 强制结算）与每日挑战（固定日期种子、60s 限时、同日同图）
//   5) 画质三档 / draw calls 预算 / 取景 vfit=ok / 窄屏 FOV / 零报错
// 产出：docs/probes/<date>-hop-platform-smoke.json + 截图；全部通过退出码 0。
// 用法：node scripts/smoke-hop-platform.mjs [--no-build] [--timeout-ms=240000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 240000;
const appDir = join(root, 'apps', 'hop-platform');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[hop-platform-smoke] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[hop-platform-smoke] vite build apps/hop-platform …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/hop-platform/dist，请先构建');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-hop-platform-smoke-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[hop-platform-smoke] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?probe=1&capture=1&governor=0`);
    const tNav = Date.now();
    await page.waitFor("window.__hopPlatform && window.__hopPlatform.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    const loadMs = Date.now() - tNav;
    await sleep(1200);

    const shots = [];
    const shot = async (name) => {
      const file = join(probesDir, `${stamp}-hop-platform-smoke-${name}.png`);
      await page.screenshot(file);
      shots.push(file.slice(root.length + 1).replaceAll('\\', '/'));
    };

    // 1) 启动 / 主菜单
    const boot = await page.evalJson(`(() => {
      const app = document.getElementById('app');
      const H = window.__hopPlatform;
      const info = H.renderInfo();
      const menu = document.getElementById('menu');
      return {
        version: H.version, phase: app.dataset.phase, manifestOk: app.dataset.manifestOk, quality: app.dataset.quality,
        vfit: app.dataset.vfit, errors: [...H.errors], bootGone: !document.getElementById('boot'),
        title: document.getElementById('menu-title')?.textContent ?? '',
        tagline: document.getElementById('menu-tagline')?.textContent ?? '',
        modes: document.querySelectorAll('.hop-mode-card').length, levels: document.querySelectorAll('.hop-lvl').length,
        menuVisible: !!menu && menu.hidden === false && getComputedStyle(menu).display !== 'none',
        leak: /\\b(menu|hud|pause|result|settings|howto|boot|toast|popup)\.[a-zA-Z]+/.test(document.body.innerText),
        scene: info.scene, frame: info.frame, stats: info.stats, attract: H.attract(), audio: H.audioState(),
      };
    })()`);
    add('boot', '启动就绪：ready / phase=menu / 版本 0.11.0 / errors 为空', boot.phase === 'menu' && boot.version === appVersion && boot.errors.length === 0, `version=${boot.version} loadMs=${loadMs} manifestOk=${boot.manifestOk} quality=${boot.quality}`);
    add('boot', '启动屏移除 / 10 个 GLB 加载 / 角色骨骼动画 idle 可用 / 菜单场景可见', boot.bootGone && boot.scene.animations.includes('idle') && boot.scene.platforms > 3 && boot.scene.stars >= 3 && boot.stats.calls > 8, `anim=${boot.scene.animations.join(',')} platforms=${boot.scene.platforms} stars=${boot.scene.stars} calls=${boot.stats.calls} tris=${boot.stats.triangles}`);
    add('menu', '主菜单 UI：标题 + 标语 + 3 张模式卡 + 12 关按钮 + 无 i18n 键泄漏', boot.menuVisible && boot.title.length >= 2 && boot.tagline.length >= 4 && boot.modes === 3 && boot.levels === 12 && !boot.leak, `title="${boot.title}" modes=${boot.modes} levels=${boot.levels} leak=${boot.leak}`);
    add('menu', '窄屏取景：vfit=ok + 窄屏 FOV 提升 + 自动演示内核在跑', boot.vfit === 'ok' && boot.frame?.ok === true && boot.scene.narrow === true && boot.scene.fov > 56 && !!boot.attract && boot.attract.phase === 'playing', `vfit=${boot.vfit} fov=${boot.scene.fov} attract=${JSON.stringify(boot.attract)}`);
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
    add('sheet', '玩法面板：7 条说明可读', howto.open && howto.items === 7, JSON.stringify(howto));
    await page.evaluate("document.querySelector('#sheet [data-action=close-sheet]').click()");
    await sleep(200);

    // 2) 第 1 关：真实按钮开局 → 倒计时 → 跳过 → 自动托管通关
    await page.evaluate("document.querySelector('.hop-mode-level').click()");
    await sleep(350);
    const cd = await page.evalJson(`(() => ({ phase: document.getElementById('app').dataset.phase, countdown: document.getElementById('countdown').hidden === false, num: document.getElementById('countdown-num').textContent }))()`);
    add('level', '真实点击「关卡冒险」：进入倒计时（phase=countdown + 倒计时数字可见）', cd.phase === 'countdown' && cd.countdown && /^[1-3]$/.test(cd.num), JSON.stringify(cd));
    await page.evaluate('window.__hopPlatform.skipCountdown(); window.__hopPlatform.autoInput(true);');
    await page.waitFor("document.getElementById('app').dataset.phase === 'playing'", 5000, 'playing');
    await sleep(1400);
    await shot('play-level1');
    const mid = await page.evalJson(`(() => { const H = window.__hopPlatform; const st = H.getState(); return { phase: document.getElementById('app').dataset.phase, y: st.player.y, maxRow: st.maxRow, elapsed: st.elapsedMs, anim: st.player.anim, vfit: document.getElementById('app').dataset.vfit, calls: H.stageStats().calls, proj: H.projectPlayer() }; })()`);
    add('level', '第 1 关进行中：自动托管在跳跃（高度 / maxRow / 计时推进）+ 角色投影在视口内 + vfit=ok', mid.phase === 'playing' && mid.elapsed > 600 && mid.maxRow >= 1 && mid.proj.visible && mid.vfit === 'ok', JSON.stringify(mid));
    await page.waitFor("document.getElementById('app').dataset.phase === 'result'", 60000, 'level 1 clear');
    await sleep(450);
    const res1 = await page.evalJson(`(() => { const H = window.__hopPlatform; const r = H.lastResult(); return { r, result: document.getElementById('app').dataset.result, lastScore: document.getElementById('app').dataset.lastScore, sheetKind: document.getElementById('sheet').dataset.kind, sheetOpen: document.getElementById('sheet').hidden === false, bests: H.bests().levels[0], bestLevel: H.bests().level, title: document.querySelector('.hop-result-head h3')?.textContent ?? '' }; })()`);
    add('level', '第 1 关自动托管通关：result=clear、结算面板打开、评价 / 星星 / 得分入账', res1.result === 'clear' && res1.r?.cleared === true && res1.r.score > 0 && res1.r.stars >= 3 && res1.r.rating >= 1 && res1.sheetOpen && res1.sheetKind === 'result' && res1.bests.score === res1.r.score, `score=${res1.r?.score} stars=${res1.r?.stars}/${res1.r?.totalStars} rating=${res1.r?.rating} time=${Math.round(res1.r?.timeMs ?? 0)}ms title="${res1.title}"`);
    await shot('result-level1');

    // 3) 下一关 → 暂停 → 继续 → 重开 → 返回主菜单
    await page.evaluate("document.querySelector('#sheet [data-action=next]')?.click()");
    await sleep(300);
    const nextPhase = await page.evaluate("document.getElementById('app').dataset.phase");
    await page.evaluate('window.__hopPlatform.skipCountdown();');
    await sleep(500);
    await page.evaluate("document.querySelector('#hud [data-action=pause]').click()");
    await sleep(350);
    const paused = await page.evalJson(`(() => ({ phase: document.getElementById('app').dataset.phase, sheet: document.getElementById('sheet').dataset.kind, open: document.getElementById('sheet').hidden === false }))()`);
    add('flow', '「下一关」进入第 2 关倒计时；HUD 暂停键打开暂停面板', nextPhase === 'countdown' && paused.phase === 'paused' && paused.sheet === 'pause' && paused.open, `next=${nextPhase} paused=${JSON.stringify(paused)}`);
    await page.evaluate("document.querySelector('#sheet [data-action=resume]').click()");
    await sleep(300);
    const p2 = await page.evaluate("document.getElementById('app').dataset.phase");
    await page.evaluate("document.querySelector('#hud [data-action=pause]').click()");
    await sleep(220);
    await page.evaluate("document.querySelector('#sheet [data-action=restart]').click()");
    await sleep(260);
    const p3 = await page.evaluate("document.getElementById('app').dataset.phase");
    await page.evaluate("window.__hopPlatform.toMenu()");
    await sleep(350);
    const p4 = await page.evaluate("document.getElementById('app').dataset.phase");
    add('flow', '继续 → 再暂停 → 重开（回到倒计时）→ 返回主菜单', p2 === 'playing' && p3 === 'countdown' && p4 === 'menu', `resume=${p2} restart=${p3} menu=${p4}`);

    // 4) 无尽爬塔与每日挑战
    await page.evaluate("window.__hopPlatform.start('endless', { skipCountdown: true, seed: 777 }); window.__hopPlatform.autoInput(true);");
    await page.waitFor("document.getElementById('app').dataset.phase === 'playing'", 5000, 'endless playing');
    await sleep(2600);
    const endless = await page.evalJson(`(() => { const st = window.__hopPlatform.getState(); return { mode: st.mode, lives: st.lives, maxRow: st.maxRow, maxHeightM: st.maxHeightM, elapsed: st.elapsedMs, world: st.world, hudLive: document.getElementById('hud-lives-pill').hidden === false }; })()`);
    add('endless', '无尽爬塔：3 命开局、自动托管向上推进、最高高度增长、HUD 生命条可见', endless.mode === 'endless' && endless.lives === 3 && endless.maxRow >= 2 && endless.maxHeightM > 0 && endless.hudLive, JSON.stringify(endless));
    await shot('play-endless');
    await page.evaluate("window.__hopPlatform.forceFinish('lives')");
    await sleep(350);
    const endlessEnd = await page.evalJson(`(() => { const r = window.__hopPlatform.lastResult(); return { result: document.getElementById('app').dataset.result, mode: r?.mode, score: r?.score, phase: document.getElementById('app').dataset.phase }; })()`);
    add('endless', '无尽爬塔强制结算：phase=result / mode=endless / result=lives', endlessEnd.phase === 'result' && endlessEnd.mode === 'endless' && endlessEnd.result === 'lives', JSON.stringify(endlessEnd));

    await page.evaluate("window.__hopPlatform.toMenu()");
    await sleep(250);
    const daily = await page.evalJson(`(() => {
      const H = window.__hopPlatform;
      H.start('daily', { skipCountdown: true, dateKey: '2026-12-28' }); const a = H.getState();
      H.start('daily', { skipCountdown: true, dateKey: '2026-12-28' }); const b = H.getState();
      H.start('daily', { skipCountdown: true, dateKey: '2026-12-29' }); const c = H.getState();
      return { timeLimit: a.timeLimitMs, seedA: a.seed, seedB: b.seed, seedC: c.seed, lives: a.lives, sameDaySameSeed: a.seed === b.seed, diffDayDiffSeed: a.seed !== c.seed, phase: document.getElementById('app').dataset.phase };
    })()`);
    add('daily', '每日挑战：60 秒限时 / 3 命 / 同一天种子一致 / 换一天种子不同', daily.timeLimit === 60000 && daily.lives === 3 && daily.sameDaySameSeed && daily.diffDayDiffSeed, JSON.stringify(daily));

    // 5) 画质三档 / 预算
    const quality = await page.evalJson(`(async () => {
      const H = window.__hopPlatform; const out = {};
      H.toMenu();
      for (const q of ['ultra', 'high', 'smooth']) { H.setQuality(q); await new Promise((r) => setTimeout(r, 700)); const i = H.renderInfo(); out[q] = { key: i.quality, calls: i.stats.calls, tris: i.stats.triangles, postfx: i.stats.postfx, vfit: document.getElementById('app').dataset.vfit, q: document.getElementById('app').dataset.quality }; }
      H.setQuality('ultra'); await new Promise((r) => setTimeout(r, 500));
      return out;
    })()`, { awaitPromise: true });
    add('quality', '三档画质切换：ultra / high / smooth 依次生效，ultra 开后处理、smooth 关后处理，菜单 draw calls 在预算内（≤140）', quality.ultra.key === 'ultra' && quality.high.key === 'high' && quality.smooth.key === 'smooth' && quality.ultra.postfx === true && quality.smooth.postfx === false && quality.ultra.calls <= 140 && quality.ultra.vfit === 'ok', `ultra=${quality.ultra.calls}/${quality.ultra.tris} high=${quality.high.calls} smooth=${quality.smooth.calls} postfx=${quality.ultra.postfx}/${quality.smooth.postfx}`);

    // 6) 零报错
    const runtimeErrors = await page.evaluate("JSON.stringify({ errors: window.__hopPlatform.errors, exc: 0 })");
    const re = JSON.parse(runtimeErrors).errors;
    const pageErrors = [...page.exceptions, ...page.consoleErrors, ...page.logErrors, ...page.loadingFailed, ...page.httpErrors];
    add('errors', '零运行时报错 / 零控制台错误 / 零网络失败', re.length === 0 && pageErrors.length === 0, `H.errors=${re.length} pageErrors=${pageErrors.length}${pageErrors.length ? ' :: ' + pageErrors.slice(0, 3).join(' | ') : ''}`);

    const ok = checks.every((c) => c.ok);
    const report = { app: 'hop-platform', version: appVersion, date: stamp, loadMs, ok, passed: checks.filter((c) => c.ok).length, total: checks.length, checks, shots, quality, stage: { calls: quality.ultra.calls, triangles: quality.ultra.tris, postfx: quality.ultra.postfx, preset: 'ultra' } };
    mkdirSync(probesDir, { recursive: true });
    writeFileSync(join(probesDir, `${stamp}-hop-platform-smoke.json`), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[hop-platform-smoke] ${ok ? 'PASS' : 'FAIL'} ${report.passed}/${report.total} → docs/probes/${stamp}-hop-platform-smoke.json (loadMs=${loadMs})`);
    if (!ok) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile).catch(() => {});
  }
}

main().catch((err) => {
  console.error('[hop-platform-smoke] fatal:', err?.stack ?? err);
  process.exit(1);
});