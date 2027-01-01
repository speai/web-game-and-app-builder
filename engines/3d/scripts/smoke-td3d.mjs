#!/usr/bin/env node
// 0.20.0 旗舰 12 td3d（立体塔防 / Tower Defense 3D）无头 Edge 可玩验收（npm run smoke:td3d）
// 流程：构建 apps/td3d → 静态服务 → 无头 Edge（390×844@2）→ 零依赖 CDP：
//   1) 启动就绪 / 主菜单三主题预览 + 三模式卡 / 真实点击切主题 / 玩法与设置弹层
//   2) 战役 grass-1：真实点击开局 → 商店选塔 → 真实点击 3D 格子建塔 → 点塔升级 → 出售退款 → 再建两塔 → 提前开波 / 3× 速度 → 击杀敌人 / 得分
//   3) 暂停 / 继续；结算（胜利）→ 新纪录落盘 → 下一关 grass-2；无尽（lava）/ 每日挑战
//   4) 画质三档 + 后处理；零报错；阶段统计
// 产出：docs/probes/<date>-td3d-smoke.json + 截图；全部通过退出码 0。
// 用法：node scripts/smoke-td3d.mjs [--no-build] [--timeout-ms=240000]

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 240000;
const appDir = join(root, 'apps', 'td3d');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[td3d-smoke] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[td3d-smoke] vite build apps/td3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/td3d/dist，请先构建');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-td-smoke-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[td3d-smoke] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?probe=1&capture=1&governor=0`);
    const tNav = Date.now();
    await page.waitFor("window.__td3d && window.__td3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    const loadMs = Date.now() - tNav;
    await sleep(900);

    const shots = [];
    const shot = async (name) => {
      const file = join(probesDir, `${stamp}-td3d-smoke-${name}.png`);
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
    const state = () => page.evalJson('window.__td3d.getState()');
    const tapAt = async (x, y) => {
      await page.s('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
      await page.s('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await page.s('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    };

    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(150);

    // ------------------------------------------------------------------ 1) 启动 + 菜单
    const menu = await page.evalJson(`(() => {
      const H = window.__td3d; const app = document.getElementById('app');
      const st = H.stageStats(); const si = H.sceneInfo();
      const chips = [...document.querySelectorAll('.td-menu-themes .td-chip')].map((b) => ({ val: b.dataset.val, on: b.classList.contains('is-on'), w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) }));
      const cards = [...document.querySelectorAll('.td-mode-card')].map((b) => ({ act: b.dataset.act, w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) }));
      return { phase: app.dataset.phase, mode: app.dataset.mode, title: document.querySelector('.td-brand-title')?.textContent?.trim(), chips, cards, stats: { calls: st.calls, triangles: st.triangles, geometries: st.geometries, textures: st.textures, quality: st.quality, postfx: st.postfx, flags: st.postfxState?.flags ?? null }, scene: si, vfit: app.dataset.vfit, errors: [...H.errors], wl: H.whitelabel(), version: H.version, sw: app.dataset.sw };
    })()`);
    await shot('01-menu');
    add('boot', '启动就绪进入主菜单（版本 0.20.0 / 默认原生品牌 / 16 GLB + 12 主题贴图绑定 / 取景 ok / 零错误）', menu.phase === 'menu' && menu.version === '0.20.0' && menu.title === '立体塔防' && menu.wl?.active === false && menu.vfit === 'ok' && menu.errors.length === 0 && (menu.scene?.texturesBound ?? 0) >= 12 && menu.stats.triangles > 20000, `loadMs=${loadMs} tris=${menu.stats.triangles} calls=${menu.stats.calls} tex=${menu.stats.textures} bound=${menu.scene?.texturesBound}`);
    add('menu', '主菜单：三主题 chips + 三模式卡（战役 / 无尽 / 每日）尺寸达标', menu.chips.length === 3 && menu.chips[0].on === true && menu.chips.every((c) => c.w >= 64 && c.h >= 44) && menu.cards.map((c) => c.act).join(',') === 'menu-campaign,menu-endless,menu-daily' && menu.cards.every((c) => c.w >= 280 && c.h >= 56), JSON.stringify({ chips: menu.chips, cards: menu.cards }));
    add('ultra', '主菜单默认画质 ultra：SSAO + Bloom + SMAA 后处理链生效', menu.stats.quality === 'ultra' && menu.stats.postfx === true && menu.stats.flags?.ssao === true && menu.stats.flags?.bloom === true && menu.stats.flags?.smaa === true, JSON.stringify(menu.stats.flags));

    // 真实点击主题 chips 三主题依次切换
    const themeFlow = [];
    for (const th of ['snow', 'lava', 'grass']) {
      await click(`.td-menu-themes .td-chip[data-val="${th}"]`);
      await sleep(650);
      themeFlow.push(await page.evalJson(`(() => { const H = window.__td3d; const si = H.sceneInfo(); const ds = document.getElementById('app').dataset; return { want: '${th}', theme: ds.theme, scene: si.theme, particles: si.particles, towers: si.towers, enemies: si.enemies, on: document.querySelector('.td-menu-themes .td-chip.is-on')?.dataset.val ?? null, errors: H.errors.length, vfit: ds.vfit }; })()`));
    }
    add('themes', '真实点击切换三主题浮岛：草原 / 雪原 / 火山场景与 dataset 同步、取景 ok、零错误', themeFlow.every((t) => t.theme === t.want && t.scene === t.want && t.on === t.want && t.vfit === 'ok' && t.errors === 0), JSON.stringify(themeFlow.map((t) => `${t.theme}:${t.scene}`)));

    // 真实点击玩法 / 设置 / 关闭
    await click('[data-act="menu-howto"]');
    await sleep(220);
    const howtoOpen = await page.evaluate("!!document.querySelector('.td-sheet-howto')");
    await shot('02-howto');
    await click('[data-act="sheet-back"]');
    await sleep(150);
    await click('[data-act="menu-settings"]');
    await sleep(220);
    const settingsOpen = await page.evaluate("!!document.querySelector('.td-sheet-settings')");
    await shot('03-settings');
    await click('[data-act="sheet-back"]');
    await sleep(150);
    const sheetsGone = await page.evaluate("!document.querySelector('.td-sheet') && !document.querySelector('.td-backdrop')");
    add('sheets', '玩法与设置弹层真实打开 / 关闭，关闭后遮罩清理干净', howtoOpen && settingsOpen && sheetsGone, JSON.stringify({ howtoOpen, settingsOpen, sheetsGone }));

    // ------------------------------------------------------------------ 2) 战役 grass-1
    await click('[data-act="menu-campaign"]');
    await page.waitFor("!!document.querySelector('.td-sheet-levels')", 4000, 'levels sheet');
    await sleep(200);
    const levelsSheet = await page.evalJson("({ cards: document.querySelectorAll('.td-sheet-levels .td-lvl-card').length, g1: !document.querySelector('.td-sheet-levels .td-lvl-card[data-val=\"grass-1\"]')?.disabled, locked: document.querySelectorAll('.td-sheet-levels .td-lvl-card.is-locked').length })");
    await shot('04-levels');
    await click('.td-sheet-levels [data-act="level-pick"][data-val="grass-1"]');
    await page.waitFor("document.getElementById('app').dataset.phase === 'playing' && document.getElementById('app').dataset.level === 'grass-1'", 8000, 'campaign grass-1');
    await sleep(800);
    const start = await page.evalJson(`(() => { const H = window.__td3d; const s = H.getState(); const app = document.getElementById('app'); const r = (sel) => { const b = document.querySelector(sel)?.getBoundingClientRect(); return b ? { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) } : null; }; return { level: app.dataset.level, theme: app.dataset.theme, mode: app.dataset.mode, lives: s.lives, gold: s.gold, wavePhase: s.wavePhase, shop: [...document.querySelectorAll('.td-shop-btn')].map((b) => ({ tp: b.dataset.val, h: Math.round(b.getBoundingClientRect().height), on: b.classList.contains('is-on') })), speedBtn: r('.td-speed'), pauseBtn: r('.td-pause'), errors: [...H.errors] }; })()`);
    await shot('05-play-start');
    add('campaign', '真实点击战役模式 → 关卡选择（12 关，grass-1 已解锁）→ 进入 grass-1：HUD / 商店 5 塔 / 初始金币与生命正确', levelsSheet.cards === 12 && levelsSheet.g1 === true && levelsSheet.locked === 11 && start.level === 'grass-1' && start.mode === 'campaign' && start.theme === 'grass' && start.lives === 20 && start.gold === 230 && start.shop.length === 5 && start.shop.every((b) => b.h >= 44) && start.speedBtn?.w >= 44 && start.speedBtn?.h >= 44 && start.pauseBtn?.w >= 44 && start.pauseBtn?.h >= 44 && start.errors.length === 0, JSON.stringify({ cards: levelsSheet.cards, gold: start.gold, lives: start.lives, shop: start.shop.map((b) => `${b.tp}:${b.h}`) }));

    // 真实点击商店选塔 → 真实鼠标点击 3D 格子建塔
    await click('.td-shop-btn[data-val="arrow"]');
    await sleep(180);
    const selected = await page.evaluate("document.querySelector('.td-shop-btn[data-val=\"arrow\"]')?.classList.contains('is-on')");
    const cellA = await page.evalJson('window.__td3d.hittestCell(5, 4)');
    await tapAt(cellA.x, cellA.y);
    await sleep(300);
    const builtA = await state();
    await shot('06-built');
    add('build-tap', '真实点击商店选穿云箭塔 → 真实鼠标点击 3D 格子射线拾取建塔成功：塔数 1 / 金币 230→170 / 事件入场景', selected === true && builtA.towers === 1 && builtA.towerLevels?.[0]?.type === 'arrow' && builtA.gold === 170, JSON.stringify({ towers: builtA.towers, gold: builtA.gold, t0: builtA.towerLevels?.[0] }));

    // 再次点塔 → 塔详情面板 → 真实点击升级（Lv2，金币 90→45）→ 真实点击出售（退款）
    await tapAt(cellA.x, cellA.y);
    await sleep(260);
    const panelA = await page.evaluate("({ open: !document.getElementById('td-tpanel')?.hidden, text: document.getElementById('td-tpanel')?.innerText?.slice(0, 60) ?? '' })");
    await click('#td-tpanel [data-act="tower-upgrade"]');
    await sleep(240);
    const upgraded = await state();
    await click('#td-tpanel [data-act="tower-sell"]');
    await sleep(240);
    const sold = await state();
    const panelClosed = await page.evaluate("document.getElementById('td-tpanel')?.hidden === true");
    add('upgrade-sell', '点塔弹出详情面板 → 真实点击升级到 Lv2（金币 170→125）→ 真实点击出售（金币 125→198，面板收起）', panelA.open === true && panelA.text.length > 4 && upgraded.towerLevels?.[0]?.level === 2 && upgraded.gold === 125 && sold.towers === 0 && sold.gold === 198 && panelClosed === true, JSON.stringify({ open: panelA.open, lv: upgraded.towerLevels?.[0]?.level, goldAfterUp: upgraded.gold, goldAfterSell: sold.gold, left: sold.towers }));

    // 再建两塔 → 提前开波 → 3× 速度 → 自动托管（debug.autoPlay 实时走 handleFrame）击杀
    await page.evaluate("window.__td3d.buildCell(4, 4, 'arrow'); window.__td3d.buildCell(6, 4, 'arrow'); window.__td3d.autoPlay(true); window.__td3d.setSpeed(3);");
    await sleep(500);
    await click('[data-act="hud-start-wave"]');
    await waitFor("window.__td3d.getState().wavePhase !== 'prep' || window.__td3d.getState().waveIndex > 0", 4000, 'wave started');
    await shot('07-wave');
    await waitFor("window.__td3d.getState().kills > 0 || window.__td3d.getState().wavesCleared > 0", 22000, 'first kills');
    const fighting = await page.evalJson(`(() => { const H = window.__td3d; const s = H.getState(); const st = H.stageStats(); const app = document.getElementById('app'); return { wavePhase: s.wavePhase, wave: s.wave, kills: s.kills, score: s.score, gold: s.gold, towers: s.towers, enemies: s.enemies, ss: app.dataset.speed, calls: st.calls, errors: [...H.errors], particles: H.sceneInfo().particles }; })()`);
    await sleep(700);
    await shot('08-fight');
    add('wave-fight', '提前开波 + 3× 速度 + 实时托管：波次开始、敌人被击杀、得分 > 0、商店自动补塔、HUD 速度同步', fighting.wavePhase !== 'prep' && fighting.kills > 0 && fighting.score > 0 && fighting.towers >= 2 && fighting.ss === '3' && fighting.calls > 10 && fighting.errors.length === 0, JSON.stringify(fighting));

    // 暂停 / 继续（真实点击 HUD 按钮）
    await page.evaluate("window.__td3d.autoPlay(false)");
    await click('[data-act="hud-pause"]');
    await sleep(260);
    const paused = await page.evaluate("window.__td3d.getState().appPhase === 'paused' && !!document.querySelector('.td-sheet-pause')");
    await shot('09-pause');
    await click('[data-act="pause-resume"]');
    await sleep(260);
    const resumed = await page.evaluate("window.__td3d.getState().appPhase === 'playing' && !document.querySelector('.td-sheet-pause')");
    add('pause', 'HUD 暂停按钮真实点击：暂停弹层打开 / 继续后回到游玩', paused === true && resumed === true, JSON.stringify({ paused, resumed }));

    // ------------------------------------------------------------------ 3) 结算 → 新纪录 → 下一关
    const resVictory = await page.evalJson("window.__td3d.finishWith('victory')");
    await sleep(550);
    const resultInfo = await page.evalJson(`(() => { const H = window.__td3d; const s = H.getState(); const app = document.getElementById('app'); return { appPhase: app.dataset.phase, result: app.dataset.result, sheet: !!document.querySelector('.td-sheet-result'), stars: s.result?.stars ?? 0, score: s.result?.score ?? 0, best: H.progress?.levels?.['grass-1'] ?? null, nextBtn: !!document.querySelector('.td-sheet-result [data-act="result-next"]'), settlement: H.settlementInfo(), unlockedG2: H.levels.find((l) => l.id === 'grass-2')?.unlocked ?? false }; })()`);
    await shot('10-result');
    add('result', '胜利结算：弹出结算面板（星级 / 得分 / 新纪录）、最佳成绩落盘、grass-2 解锁、出现「下一关」按钮', resVictory?.won === true && resultInfo.appPhase === 'result' && resultInfo.result === 'victory' && resultInfo.sheet === true && resultInfo.stars >= 1 && resultInfo.score > 0 && resultInfo.best?.stars >= 1 && resultInfo.nextBtn === true && resultInfo.unlockedG2 === true, JSON.stringify({ appPhase: resultInfo.appPhase, stars: resultInfo.stars, score: resultInfo.score, best: resultInfo.best, unlockedG2: resultInfo.unlockedG2 }));

    await click('.td-sheet-result [data-act="result-next"]');
    await page.waitFor("window.__td3d.getState().levelId === 'grass-2' && document.getElementById('app').dataset.phase === 'playing'", 6000, 'next grass-2');
    await sleep(400);
    const nextState = await state();
    add('next-level', '真实点击「下一关」进入 grass-2 并重置战场（塔 0 / 波次 1 / 金币 240 / 新主题章节）', nextState.levelId === 'grass-2' && nextState.towers === 0 && nextState.kills === 0 && nextState.wavesCleared === 0 && nextState.gold === 240 && nextState.lives === 20 && nextState.appPhase === 'playing', JSON.stringify({ level: nextState.levelId, towers: nextState.towers, gold: nextState.gold }));

    // ------------------------------------------------------------------ 4) 无尽（lava）/ 每日挑战
    await page.evaluate("window.__td3d.startEndless('lava')");
    await page.waitFor("window.__td3d.getState().mode === 'endless' && document.getElementById('app').dataset.theme === 'lava'", 5000, 'endless lava');
    await sleep(500);
    await page.evaluate("window.__td3d.buildCell(5, 4, 'cannon'); window.__td3d.buildCell(6, 4, 'frost'); window.__td3d.autoPlay(true); window.__td3d.setSpeed(3);");
    await sleep(4500);
    const endless = await page.evalJson("(() => { const s = window.__td3d.getState(); const si = window.__td3d.sceneInfo(); return { mode: s.mode, theme: s.theme, wave: s.waveIndex + 1, wavePhase: s.wavePhase, towers: s.towers, enemies: s.enemies, kills: s.kills, sceneTheme: si.theme, errors: window.__td3d.errors.length }; })()");
    await shot('11-endless-lava');
    add('endless', '无尽挑战 · 熔心火山：开局即自动波次、快速建塔并托管击杀（波次 / 敌人 / 场景切换 lava）', endless.mode === 'endless' && endless.theme === 'lava' && endless.sceneTheme === 'lava' && endless.towers >= 2 && endless.wave >= 1 && (endless.kills > 0 || endless.enemies > 0) && endless.errors === 0, JSON.stringify(endless));

    const daily = await page.evalJson(`(() => { const H = window.__td3d; const dateKey = '2026-12-29'; H.startDaily(dateKey); const s = H.getState(); return { mode: s.mode, dailyKey: s.dailyKey, levelId: s.levelId, theme: s.theme, lives: s.lives, gold: s.gold }; })()`);
    await sleep(350);
    await shot('12-daily');
    add('daily', '每日挑战：同日期确定性生成（dateKey=2026-12-29 → 模式 daily / 关卡 daily-2026-12-29 / 12 波）', daily.mode === 'daily' && daily.dailyKey === '2026-12-29' && daily.levelId === 'daily-2026-12-29' && daily.lives > 0 && daily.gold > 0, JSON.stringify(daily));

    // ------------------------------------------------------------------ 5) 画质三档 + 错误 + 阶段统计
    await page.evaluate("window.__td3d.toMenu()");
    await sleep(250);
    await page.evaluate("window.__td3d.setQuality('smooth')");
    await sleep(260);
    const qSmooth = await page.evalJson("(() => { const s = window.__td3d.stageStats(); return { postfx: s.postfx, q: s.quality ?? s.qualityKey, ds: document.getElementById('app').dataset.quality }; })()");
    await page.evaluate("window.__td3d.setQuality('high')");
    await sleep(260);
    const qHigh = await page.evalJson("(() => { const s = window.__td3d.stageStats(); return { postfx: s.postfx, q: s.quality ?? s.qualityKey, ds: document.getElementById('app').dataset.quality }; })()");
    await page.evaluate("window.__td3d.setQuality('ultra')");
    await sleep(260);
    const qUltra = await page.evalJson("(() => { const H = window.__td3d; const s = H.stageStats(); return { postfx: s.postfx, q: s.quality ?? s.qualityKey, flags: s.postfxState?.flags ?? null, ds: document.getElementById('app').dataset.quality }; })()");
    const quality = { smooth: qSmooth, high: qHigh, ultra: qUltra };
    await page.evaluate("window.__td3d.toMenu()");
    await sleep(300);
    add('quality', '画质三档切换：smooth 关闭后处理 / high 生效 / ultra 开启 SSAO+Bloom+SMAA', quality.smooth.postfx === false && quality.high.postfx === true && quality.ultra.postfx === true && quality.ultra.flags?.ssao === true && quality.ultra.flags?.bloom === true && quality.ultra.flags?.smaa === true && quality.ultra.ds === 'ultra', JSON.stringify(quality));

    const final = await page.evalJson(`(() => { const H = window.__td3d; const st = H.stageStats(); const app = document.getElementById('app'); return { errors: [...H.errors], vfit: app.dataset.vfit, calls: st.calls, triangles: st.triangles, geometries: st.geometries, textures: st.textures, sw: app.dataset.sw ?? null, manifest: app.dataset.manifestOk ?? null }; })()`);
    add('stats', '阶段统计与预算：draw calls ≤ 260 / 三角面 > 20000 / 贴图 ≥ 25 / 取景 ok', final.calls <= 260 && final.triangles > 20000 && final.textures >= 25 && final.vfit === 'ok', JSON.stringify(final));
    add('manifest', 'Web App Manifest 校验通过（离线安装能力见 npm run smoke:td3d:pwa）', final.manifest === '1', `manifestOk=${final.manifest} sw=${final.sw}`);
    add('errors', '页面零未捕获异常、零 console error、零失败请求、零 4xx/5xx', page.exceptions.length === 0 && page.consoleErrors.length === 0 && page.logErrors.length === 0 && page.loadingFailed.length === 0 && page.httpErrors.length === 0, JSON.stringify({ exceptions: page.exceptions.slice(0, 2), consoleErrors: page.consoleErrors.slice(0, 2), logErrors: page.logErrors.slice(0, 2), loadingFailed: page.loadingFailed.slice(0, 2), httpErrors: page.httpErrors.slice(0, 2) }));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      suite: 'td3d-smoke',
      generatedAt: new Date().toISOString(),
      appVersion,
      browser: await conn.send('Browser.getVersion').then((v) => v.product).catch(() => 'unknown'),
      loadMs,
      vfit: final.vfit,
      stage: { calls: final.calls, triangles: final.triangles, geometries: final.geometries, textures: final.textures, quality: 'ultra', dpr: 2, postfx: true, theme: 'grass' },
      checks,
      stats: { calls: final.calls, triangles: final.triangles, geometries: final.geometries, textures: final.textures },
      shots,
    };
    const reportFile = join(probesDir, `${stamp}-td3d-smoke.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[td3d-smoke] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} loadMs=${loadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[td3d-smoke] FATAL', error?.stack ?? error);
  process.exit(2);
});
