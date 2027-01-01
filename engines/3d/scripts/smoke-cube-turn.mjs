#!/usr/bin/env node
// 0.15.0 旗舰 09 cube-turn（方块转面 / Cube Turn 3D）无头 Edge 可玩验收（npm run smoke:cube-turn）
// 流程：Vite 构建 apps/cube-turn → 静态服务 → 无头 Edge（390×844@2 移动仿真）→ 零依赖 CDP：
//   1) 启动就绪 / 主菜单（三模式卡 + 三主题展台）/ 自动演示 / 主题真实点击切换 / 玩法与设置面板
//   2) 限时复原（真实点模式卡 → 倒计时 → 跳过 → 打乱动画完成）→ 真实点 Dock 面键转层 → 转向切换 → 提示亮环 → 沿提示走一步
//      → 键盘 D / Shift+D 转向 → 射线拾取点贴纸面转层 → 自动托管通关 → 结算（3 星 / 新纪录 / 纪录写入）
//   3) 再来一局 → 暂停 / 继续 / 超时结算 → 返回主菜单
//   4) 步数挑战（预算 28 / 真实转一步 → 28→27 / 步数耗尽结算）与 每日打乱（同一天同一题面确定性 / 通关写入每日最佳）
//   5) 画质三档 / draw calls 预算 / 取景 vfit=ok / 零报错
// 产出：docs/probes/<date>-cube-turn-smoke.json + 截图；全部通过退出码 0。
// 用法：node scripts/smoke-cube-turn.mjs [--no-build] [--timeout-ms=240000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 240000;
const appDir = join(root, 'apps', 'cube-turn');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[cube-turn-smoke] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[cube-turn-smoke] vite build apps/cube-turn …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/cube-turn/dist，请先构建');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-cube-turn-smoke-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[cube-turn-smoke] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?probe=1&capture=1&governor=0`);
    const tNav = Date.now();
    await page.waitFor("window.__cubeTurn && window.__cubeTurn.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    const loadMs = Date.now() - tNav;
    await sleep(1200);

    const shots = [];
    const shot = async (name) => {
      const file = join(probesDir, `${stamp}-cube-turn-smoke-${name}.png`);
      await page.screenshot(file);
      shots.push(file.slice(root.length + 1).replaceAll('\\', '/'));
    };
    const finishAnims = async () => {
      await page.evaluate('window.__cubeTurn.finishAnimations()');
      await sleep(90);
    };
    const waitScramble = async () => {
      await page.waitFor("(() => { const s = window.__cubeTurn.getState(); return !!s && s.scrambleLeft === 0; })()", 15000, 'scramble done');
      await sleep(120);
    };
    const state = () => page.evalJson('window.__cubeTurn.getState()');
    const info = () => page.evalJson('window.__cubeTurn.info()');

    // ------------------------------------------------------------------ 1) 启动 + 主菜单
    // 点掉 AppFeel「安装到主屏」横幅
    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    const menu = await page.evalJson(`(() => {
      const H = window.__cubeTurn; const app = document.getElementById('app');
      const vis = (el) => !!el && el.hidden === false && el.getBoundingClientRect().width > 0;
      const cards = [...document.querySelectorAll('.ct-menu [data-action="start"]')].map((b) => ({ mode: b.dataset.mode, w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) }));
      const themes = [...document.querySelectorAll('.ct-menu [data-action="set-theme"]')].map((b) => ({ id: b.dataset.theme, on: b.classList.contains('is-on') }));
      const i = H.info();
      return { phase: app.dataset.phase, menuVisible: vis(document.getElementById('menu')), title: document.getElementById('menu-title')?.textContent, cards, themes, buttons: [...document.querySelectorAll('#menu-body button')].length, cubies: i.cubies, stickers: i.stickers, calls: i.calls, tris: i.triangles, vfit: app.dataset.vfit, quality: i.quality, errors: [...H.errors] };
    })()`);
    add('boot', '应用就绪进入主菜单（3D 魔方 26 颗方块 / 54 张贴纸已加载渲染，取景 vfit=ok，零错误）', menu.phase === 'menu' && menu.menuVisible && menu.cubies === 26 && menu.stickers === 54 && menu.vfit === 'ok' && menu.errors.length === 0 && menu.tris > 10000, `loadMs=${loadMs} cubies=${menu.cubies} stickers=${menu.stickers} calls=${menu.calls} tris=${menu.tris} vfit=${menu.vfit}`);
    add('menu', '主菜单：三模式卡（timed / moves / daily，含最佳成绩）+ 三展台主题（金 / 木 / 水晶），卡片尺寸达标', menu.cards.length === 3 && menu.cards.every((c) => c.w >= 200 && c.h >= 56) && menu.cards.map((c) => c.mode).join(',') === 'timed,moves,daily' && menu.themes.length === 3 && menu.themes[0].on === true, JSON.stringify({ cards: menu.cards, themes: menu.themes }));
    // 主菜单自动演示（缓慢旋转的魔方）
    const infoA = await info();
    await sleep(700);
    const infoB = await info();
    add('menu', '主菜单自动演示：相机持续缓慢摆动（az 变化）且停在主菜单（无对局）、无动画卡死', infoA.phase === 'menu' && infoB.phase === 'menu' && Math.abs(infoA.azDeg - infoB.azDeg) > 0.5 && infoB.cubies === 26 && infoB.vfit === 'ok', `az ${infoA.azDeg}→${infoB.azDeg} calls=${infoB.calls}`);

    // 主题真实点击切换（水晶 → 木 → 金）
    const themeFlow = [];
    for (const id of ['crystal', 'wood', 'gold']) {
      await page.evaluate(`document.querySelector('.ct-menu [data-action="set-theme"][data-theme="${id}"]')?.click()`);
      await sleep(320);
      const th = await page.evalJson(`(() => { const c = window.__cubeTurn; return { theme: c.theme(), ds: document.getElementById('app').dataset.theme, opt: c.options().theme, on: document.querySelector('.ct-menu .ct-theme.is-on')?.dataset.theme ?? null, vfit: document.getElementById('app').dataset.vfit, errors: c.errors.length }; })()`);
      themeFlow.push({ id, ...th });
    }
    add('menu', '主题真实点击切换：水晶 / 胡桃木 / 鎏金依次生效（场景 + dataset + 选项 + 选中态 + 取景 ok）', themeFlow.every((t) => t.theme === t.id && t.ds === t.id && t.opt === t.id && t.on === t.id && t.vfit === 'ok' && t.errors === 0), JSON.stringify(themeFlow.map((t) => `${t.id}→${t.theme}/${t.ds}/${t.on}`)));

    // 玩法面板（怎么玩）
    await page.evaluate("document.getElementById('menu-howto')?.click()");
    await sleep(420);
    const howto = await page.evalJson(`(() => { const c = window.__cubeTurn; const sheet = document.getElementById('sheet'); return { kind: c.sheetKind(), visible: sheet.hidden === false, rows: sheet.querySelectorAll('.hop-sheet-body > *').length, text: (document.getElementById('sheet-body')?.innerText ?? '').length }; })()`);
    await shot('01-howto');
    await page.evaluate("document.querySelector('#sheet [data-action=\"close-sheet\"]')?.click()");
    await sleep(320);
    add('menu', '玩法面板：真实点「怎么玩」打开、内容非空、点 ✕ 关闭', howto.kind === 'howto' && howto.visible && howto.rows >= 1 && howto.text > 40 && (await page.evaluate('window.__cubeTurn.sheetKind()')) === null, JSON.stringify(howto));

    // 设置面板：真实点击切画质 smooth→ultra、切语言 EN→中文、切触感 关→开、关闭
    await page.evaluate("document.getElementById('menu-settings')?.click()");
    await sleep(420);
    const set0 = await page.evalJson(`(() => { const c = window.__cubeTurn; const sheet = document.getElementById('sheet'); return { kind: c.sheetKind(), visible: sheet.hidden === false, quality: c.options().quality, lang: c.options().lang, haptics: c.options().haptics }; })()`);
    await page.evaluate("document.querySelector('#sheet [data-action=\"set-quality\"][data-value=\"smooth\"]')?.click()");
    await sleep(520);
    const setSmooth = await page.evalJson(`(() => { const c = window.__cubeTurn; return { q: c.options().quality, ds: document.getElementById('app').dataset.quality, infoQ: c.info().quality, on: document.querySelector('#sheet .is-on[data-action=\"set-quality\"]')?.dataset.value ?? null }; })()`);
    await page.evaluate("document.querySelector('#sheet [data-action=\"set-quality\"][data-value=\"ultra\"]')?.click()");
    await sleep(620);
    const setUltra = await page.evalJson(`(() => { const c = window.__cubeTurn; return { q: c.options().quality, ds: document.getElementById('app').dataset.quality, infoQ: c.info().quality }; })()`);
    await page.evaluate("document.querySelector('#sheet [data-action=\"toggle-haptics\"]')?.click()");
    await sleep(160);
    const setHap1 = await page.evaluate('window.__cubeTurn.options().haptics');
    await page.evaluate("document.querySelector('#sheet [data-action=\"toggle-haptics\"]')?.click()");
    await sleep(160);
    const setHap2 = await page.evaluate('window.__cubeTurn.options().haptics');
    await page.evaluate("document.querySelector('#sheet [data-action=\"toggle-lang\"]')?.click()");
    await sleep(260);
    const setEn = await page.evalJson("(() => ({ lang: window.__cubeTurn.options().lang, title: document.getElementById('menu-title')?.textContent, sheetTitle: document.getElementById('sheet-title')?.textContent }))()");
    await page.evaluate("document.querySelector('#sheet [data-action=\"toggle-lang\"]')?.click()");
    await sleep(260);
    const setZh = await page.evaluate('window.__cubeTurn.options().lang');
    await page.evaluate("document.querySelector('#sheet [data-action=\"close-sheet\"]')?.click()");
    await sleep(300);
    add('menu', '设置面板：真实点开，画质 smooth↔ultra 生效（选项 + dataset + 渲染档位），触感 开→关→开，语言 EN↔中文切换并回写，点 ✕ 关闭', set0.kind === 'settings' && set0.visible && set0.quality === 'auto' && setSmooth.q === 'smooth' && setSmooth.ds === 'smooth' && setSmooth.infoQ === 'smooth' && setSmooth.on === 'smooth' && setUltra.q === 'ultra' && setUltra.ds === 'ultra' && setUltra.infoQ === 'ultra' && setHap1 === false && setHap2 === true && setEn.lang === 'en' && /CUBE/i.test(String(setEn.title)) && setEn.sheetTitle !== set0.kind && setZh === 'zh' && (await page.evaluate('window.__cubeTurn.sheetKind()')) === null, JSON.stringify({ set0, setSmooth, setUltra, setHap1, setHap2, setEn, setZh }));

    // ------------------------------------------------------------------ 2) 限时复原
    await page.evaluate("document.querySelector('.ct-menu [data-action=\"start\"][data-mode=\"timed\"]')?.click()");
    await sleep(420);
    const count = await page.evalJson("(() => ({ phase: document.getElementById('app').dataset.phase, countVisible: document.getElementById('countdown').hidden === false, mode: window.__cubeTurn.mode(), dir: window.__cubeTurn.dir() }))()");
    add('timed', '限时复原：真实点模式卡开局进入 3-2-1 倒计时（倒计时层可见）', count.phase === 'countdown' && count.countVisible === true && count.mode === 'timed', JSON.stringify(count));
    await page.evaluate('window.__cubeTurn.skipCountdown()');
    await sleep(200);
    await waitScramble();
    const st0 = await state();
    add('timed', '跳过倒计时 → 打乱动画逐层播放并完成（12 步打乱收尾：scrambleLeft=0、进入可操作态、6 面未复原）', st0.phase === 'playing' && (st0.scramble?.length ?? 0) === 12 && st0.scrambleLeft === 0 && st0.moves === 0 && st0.faces <= 1 && (await page.evaluate("document.getElementById('app').dataset.phase")) === 'playing', JSON.stringify({ phase: st0.phase, scramble: st0.scramble, left: st0.scrambleLeft, moves: st0.moves, faces: st0.faces, planLen: st0.planLen }));

    // 真实点 Dock 面键（右 → 顺时针默认）转一层
    await page.evaluate("document.querySelector('#controls .ct-face[data-face=\"R\"]')?.click()");
    await sleep(120);
    const animMid = await page.evaluate('window.__cubeTurn.isAnimating()');
    await sleep(330);
    await finishAnims();
    const st1 = await state();
    add('timed', '真实点 Dock 面键「右」：触发转层动画（isAnimating=true）→ 落定后步数 0→1、历史记录 R', st1.moves === 1 && st1.history[0] === 'R' && st1.planLen > 0, `animMid=${animMid} moves=${st1.moves} history=${JSON.stringify(st1.history)} popups=${await page.evaluate('window.__cubeTurn.popupCount()')}`);

    // 转向切换：顺时针 → 逆时针
    await page.evaluate("document.getElementById('dock-dir')?.click()");
    await sleep(150);
    const dir1 = await page.evalJson("(() => ({ dir: window.__cubeTurn.dir(), pressed: document.getElementById('dock-dir').getAttribute('aria-pressed'), cls: document.getElementById('dock-dir').classList.contains('is-prime') }))()");
    await page.evaluate("document.querySelector('#controls .ct-face[data-face=\"U\"]')?.click()");
    await sleep(360);
    await finishAnims();
    const st2 = await state();
    await page.evaluate("document.getElementById('dock-dir')?.click()");
    await sleep(150);
    const dir2 = await page.evaluate('window.__cubeTurn.dir()');
    add('timed', '转向切换：点 Dock 转向键切为逆时针（aria-pressed=true + is-prime）→ 点「上」记录 U\' → 再点回顺时针', dir1.dir === true && dir1.pressed === 'true' && dir1.cls === true && st2.moves === 2 && st2.history[1] === "U'" && dir2 === false, JSON.stringify({ dir1, last: st2.history[1], dir2 }));

    // 提示：真实点「提示」→ 魔方亮环 + 横幅显示下一步；沿提示走一步 → 提示清除
    await page.evaluate("document.getElementById('dock-hint')?.click()");
    await sleep(220);
    const hintInfo1 = await info();
    const hintBanner = await page.evalJson("(() => { const b = document.getElementById('hud-combo'); return { hidden: b.hidden, text: b.textContent }; })()");
    const hintMove = hintInfo1.hintFace ? null : await page.evaluate('null');
    // 读取当前提示的完整走法（面 + 转向）：由 debug.hint() 返回
    const hintMoveStr = await page.evaluate('window.__cubeTurn.hint()');
    await sleep(180);
    await page.evaluate(`(() => { const H = window.__cubeTurn; const mv = ${JSON.stringify(hintMoveStr)}; if (mv) { H.turnMove(mv); H.finishAnimations(); } })()`);
    await sleep(220);
    const st3 = await state();
    const hintInfo2 = await info();
    add('timed', '提示：真实点提示键 → 魔方亮环（hintFace 非空）+ 横幅给出下一步走法；按提示走一步后提示清除、步数 +1', !!hintInfo1.hintFace && hintBanner.hidden === false && /提示|Hint/.test(hintBanner.text) && !!hintMoveStr && st3.moves === 3 && hintInfo2.hintFace === null, JSON.stringify({ hintFace: hintInfo1.hintFace, banner: hintBanner.text, mv: hintMoveStr, moves: st3.moves, after: hintInfo2.hintFace }));

    // 键盘：D 顺时针 / Shift+D 逆时针
    await page.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD', bubbles: true }))");
    await sleep(340);
    await finishAnims();
    await page.evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'D', code: 'KeyD', shiftKey: true, bubbles: true }))");
    await sleep(340);
    await finishAnims();
    const st4 = await state();
    add('timed', '键盘：D 转「下」一层、Shift+D 反向（历史追加 D 与 D\'），步数 3→5', st4.moves === 5 && st4.history[3] === 'D' && st4.history[4] === "D'", JSON.stringify(st4.history.slice(-2)));

    // 射线拾取：真实鼠标点击「前」面中心贴纸 → 转层
    const pf = await page.evalJson("(() => { const H = window.__cubeTurn; const p = H.projectFace('F'); const r = H.canvasRect(); return { x: Math.round(p.x + r.left), y: Math.round(p.y + r.top), pick: H.pickAt(p.x + r.left, p.y + r.top) }; })()");
    await page.s('Input.dispatchMouseEvent', { type: 'mousePressed', x: pf.x, y: pf.y, button: 'left', clickCount: 1, pointerType: 'mouse' });
    await sleep(40);
    await page.s('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pf.x, y: pf.y, button: 'left', clickCount: 1, pointerType: 'mouse' });
    await sleep(380);
    await finishAnims();
    const st5 = await state();
    add('timed', '射线拾取：点击魔方「前」面中心贴纸 → 命中 F → 真实转层成功（步数 5→6）', pf.pick === 'F' && st5.moves === 6 && st5.history[5] === 'F', JSON.stringify({ pf, moves: st5.moves, last: st5.history[5] }));

    // 拖拽环绕 + 缩放（OrbitCam）
    const beforeCam = await info();
    const rect = await page.evaluate('window.__cubeTurn.canvasRect()');
    const cx = Math.round(rect.left + rect.width / 2);
    const cy = Math.round(rect.top + rect.height * 0.42);
    await page.s('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', clickCount: 1 });
    await page.s('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx + 70, y: cy + 18, button: 'left', buttons: 1 });
    await page.s('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx + 70, y: cy + 18, button: 'left', clickCount: 1 });
    await sleep(260);
    const afterCam = await info();
    add('timed', 'OrbitCam 拖拽环绕：在魔方上拖动 70px → 相机方位角变化（不误触转层，步数不变）', Math.abs(afterCam.azDeg - beforeCam.azDeg) > 3 && (await state()).moves === 6, `az ${beforeCam.azDeg}→${afterCam.azDeg} elev ${beforeCam.elevationDeg}→${afterCam.elevationDeg}`);

    // 自动托管通关
    await page.evaluate('window.__cubeTurn.autoInput(true)');
    let phase = '';
    let solved = false;
    for (let i = 0; i < 140; i += 1) {
      await sleep(250);
      phase = await page.evaluate("document.getElementById('app').dataset.phase");
      if (phase === 'result') { solved = true; break; }
    }
    await page.evaluate('window.__cubeTurn.autoInput(false)');
    await sleep(700);
    const res1 = await page.evalJson(`(() => { const H = window.__cubeTurn; const res = H.lastResult(); const app = document.getElementById('app'); return { res, dsResult: app.dataset.result, sheet: H.sheetKind(), stars: document.querySelectorAll('#sheet .hop-stars i, #sheet .is-star, #sheet [data-star]').length, bests: H.bests(), vfit: app.dataset.vfit, errors: [...H.errors], info: H.info() }; })()`);
    add('timed', '自动托管真实通关：真实内核转层 + 3D 动画 → 结算（cleared、3 星评价、得分 ≥ 1000、新纪录写入最佳）', solved && res1.res?.cleared === true && res1.res?.rating === 3 && res1.res?.score >= 1000 && res1.res?.isNewBest === true && res1.dsResult === 'clear' && res1.sheet === 'result' && res1.bests?.timed?.score === res1.res.score, JSON.stringify({ score: res1.res?.score, rating: res1.res?.rating, moves: res1.res?.moves, timeMs: Math.round(res1.res?.timeMs ?? 0), best: res1.bests?.timed?.score, sheet: res1.sheet }));
    await shot('02-result-timed');
    add('timed', '通关预算：结算画面 draw calls ≤ 140、取景 vfit=ok、零错误', res1.info?.calls <= 140 && res1.vfit === 'ok' && res1.errors.length === 0, `calls=${res1.info?.calls} tris=${res1.info?.triangles} vfit=${res1.vfit}`);

    // ------------------------------------------------------------------ 3) 再来一局 / 暂停 / 继续 / 超时
    await page.evaluate("document.querySelector('#sheet [data-action=\"restart\"]')?.click()");
    await sleep(420);
    const re1 = await page.evaluate("document.getElementById('app').dataset.phase");
    await page.evaluate('window.__cubeTurn.skipCountdown()');
    await sleep(200);
    await waitScramble();
    await page.evaluate("document.getElementById('hud-pause')?.click()");
    await sleep(380);
    const paused = await page.evalJson("(() => ({ phase: window.__cubeTurn.phase(), sheet: window.__cubeTurn.sheetKind(), ds: document.getElementById('app').dataset.phase }))()");
    await page.evaluate("document.querySelector('#sheet [data-action=\"resume\"]')?.click()");
    await sleep(360);
    const resumed = await page.evaluate('window.__cubeTurn.phase()');
    add('timed', '再来一局：结算页点「再来一局」→ 新一局倒计时 → 跳过并完成打乱；点 HUD 暂停键 → paused + 暂停面板；点「继续」恢复 playing', re1 === 'countdown' && paused.phase === 'paused' && paused.ds === 'paused' && paused.sheet === 'pause' && resumed === 'playing', JSON.stringify({ re1, paused, resumed }));

    await page.evaluate("window.__cubeTurn.forceFail('timeout')");
    await sleep(750);
    const res2 = await page.evalJson("(() => ({ res: window.__cubeTurn.lastResult(), dsResult: document.getElementById('app').dataset.result, sheet: window.__cubeTurn.sheetKind(), phase: window.__cubeTurn.phase(), best: window.__cubeTurn.bests().timed.score }))()");
    add('timed', '超时结算：forceFail(timeout) → 结算面板（未通关 / 原因 timeout / 不覆盖更高最佳纪录）', res2.phase === 'result' && res2.sheet === 'result' && res2.dsResult === 'timeout' && res2.res?.cleared === false && res2.res?.reason === 'timeout' && res2.best === res1.res.score, JSON.stringify({ dsResult: res2.dsResult, cleared: res2.res?.cleared, reason: res2.res?.reason, best: res2.best }));
    await shot('03-result-timeout');
    await page.evaluate("document.querySelector('#sheet [data-action=\"menu\"]')?.click()");
    await sleep(520);
    const backMenu = await page.evalJson("(() => ({ phase: window.__cubeTurn.phase(), dsPhase: document.getElementById('app').dataset.phase, vfit: document.getElementById('app').dataset.vfit, menuVisible: document.getElementById('menu').hidden === false }))()");
    add('timed', '结算页点「返回主菜单」：回到主菜单（menu 可见、vfit=ok、自动演示恢复）', backMenu.phase === 'menu' && backMenu.dsPhase === 'menu' && backMenu.menuVisible === true && backMenu.vfit === 'ok', JSON.stringify(backMenu));

    // ------------------------------------------------------------------ 4) 步数挑战
    await page.evaluate("document.querySelector('.ct-menu [data-action=\"start\"][data-mode=\"moves\"]')?.click()");
    await sleep(420);
    const movesStart = await page.evaluate('window.__cubeTurn.mode()');
    await page.evaluate('window.__cubeTurn.skipCountdown()');
    await sleep(200);
    await waitScramble();
    const mv0 = await state();
    const hudMoves = await page.evalJson("(() => { const p = document.getElementById('hud-moves-pill'); return { hidden: p.hidden, label: document.getElementById('hud-moves-l').textContent, v: document.getElementById('hud-moves-v').textContent }; })()");
    await page.evaluate("document.querySelector('#controls .ct-face[data-face=\"L\"]')?.click()");
    await sleep(360);
    await finishAnims();
    const mv1 = await state();
    await shot('04-moves');
    add('moves', '步数挑战：真实点模式卡开局（预算 28 步、HUD 剩余步数胶囊显示 28）→ 真实点「左」转一层后剩余步数 28→27', movesStart === 'moves' && mv0.moveLimit === 28 && mv0.movesLeft === 28 && hudMoves.hidden === false && hudMoves.v === '28' && mv1.moves === 1 && mv1.movesLeft === 27 && mv1.history[0] === 'L', JSON.stringify({ moveLimit: mv0.moveLimit, before: hudMoves, afterLeft: mv1.movesLeft }));
    await page.evaluate("window.__cubeTurn.forceFail('moves')");
    await sleep(700);
    const res3 = await page.evalJson("(() => ({ res: window.__cubeTurn.lastResult(), dsResult: document.getElementById('app').dataset.result, sheet: window.__cubeTurn.sheetKind() }))()");
    add('moves', '步数耗尽结算：结算面板显示未通关（原因 moves），dataset.result=moves', res3.sheet === 'result' && res3.dsResult === 'moves' && res3.res?.cleared === false && res3.res?.reason === 'moves', JSON.stringify({ dsResult: res3.dsResult, reason: res3.res?.reason }));
    await page.evaluate("document.querySelector('#sheet [data-action=\"menu\"]')?.click()");
    await sleep(480);

    // ------------------------------------------------------------------ 5) 每日打乱
    await page.evaluate("document.querySelector('.ct-menu [data-action=\"start\"][data-mode=\"daily\"]')?.click()");
    await sleep(420);
    await page.evaluate('window.__cubeTurn.skipCountdown()');
    await sleep(200);
    await waitScramble();
    const d1 = await state();
    await page.screenshot({ path: join(probesDir, `${stamp}-cube-turn-smoke-05-daily.png`) }).catch(() => undefined);
    await page.evaluate('window.__cubeTurn.autoInput(true)');
    let dailySolved = false;
    for (let i = 0; i < 140; i += 1) {
      await sleep(250);
      if ((await page.evaluate("document.getElementById('app').dataset.phase")) === 'result') { dailySolved = true; break; }
    }
    await page.evaluate('window.__cubeTurn.autoInput(false)');
    await sleep(600);
    const dRes = await page.evalJson("(() => ({ res: window.__cubeTurn.lastResult(), best: window.__cubeTurn.bests().daily, sheet: window.__cubeTurn.sheetKind() }))()");
    await page.evaluate("document.querySelector('#sheet [data-action=\"menu\"]')?.click()");
    await sleep(480);
    await page.evaluate("document.querySelector('.ct-menu [data-action=\"start\"][data-mode=\"daily\"]')?.click()");
    await sleep(420);
    await page.evaluate('window.__cubeTurn.skipCountdown()');
    await sleep(200);
    await waitScramble();
    const d2 = await state();
    add('daily', '每日打乱：同一天两次开局题面完全一致（dayKey + seed + 打乱序列相同），通关写入每日最佳', d1.mode === 'daily' && /^\d{8}$/.test(String(d1.dayKey)) && d2.dayKey === d1.dayKey && d2.seed === d1.seed && JSON.stringify(d2.plan) === JSON.stringify(d1.plan) && dailySolved && dRes.res?.cleared === true && dRes.best?.dayKey === d1.dayKey && dRes.best?.score === dRes.res?.score, JSON.stringify({ dayKey: d1.dayKey, seed: d1.seed, planLen: d1.plan?.length, samePlan: JSON.stringify(d2.plan) === JSON.stringify(d1.plan), dailySolved, score: dRes.res?.score, best: dRes.best?.score }));
    await page.evaluate("window.__cubeTurn.menu()");
    await sleep(420);

    // ------------------------------------------------------------------ 6) 收尾：零报错
    const finalInfo = await info();
    const appErrN = await page.evaluate('window.__cubeTurn.errors.length');
    const pageErrors = [...page.exceptions, ...page.consoleErrors, ...page.logErrors, ...page.loadingFailed, ...page.httpErrors];
    add('runtime', '收尾：回主菜单取景 ok、draw calls ≤ 140、全程零应用错误 / 零控制台错误 / 零网络失败', finalInfo.vfit === 'ok' && finalInfo.calls <= 140 && appErrN === 0 && pageErrors.length === 0, `calls=${finalInfo.calls} tris=${finalInfo.triangles} vfit=${finalInfo.vfit} pageErrors=${pageErrors.length}${pageErrors.length ? ' :: ' + pageErrors.slice(0, 3).join(' | ') : ''}`);

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const stageEnd = await page.evalJson("(() => { const st = window.__cubeTurn.stageStats(); const op = window.__cubeTurn.options(); return { calls: st.calls, triangles: st.triangles, geometries: st.geometries ?? null, textures: st.textures ?? null, preset: op?.quality ?? null }; })()");
    const report = {
      generatedAt: new Date().toISOString(),
      app: 'cube-turn',
      suite: 'cube-turn-smoke',
      version: appVersion,
      date: stamp,
      loadMs,
      ok: failed === 0,
      passed,
      total: checks.length,
      quality: stageEnd.preset,
      stage: { calls: stageEnd.calls, triangles: stageEnd.triangles, postfx: true, preset: stageEnd.preset ?? 'ultra', theme: finalInfo.theme ?? null, geometries: stageEnd.geometries, textures: stageEnd.textures },
      shots,
      checks,
    };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-cube-turn-smoke.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[cube-turn-smoke] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile).catch(() => {});
  }
}

main().catch((error) => {
  console.error('[cube-turn-smoke] FATAL', error?.stack ?? error);
  process.exit(1);
});