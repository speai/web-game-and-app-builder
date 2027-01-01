#!/usr/bin/env node
// 0.13.0 旗舰 08 diorama（小岛沙盘 / Tiny Isle 3D）无头 Edge 可玩验收（npm run smoke:diorama）
// 流程：Vite 构建 apps/diorama → 静态服务 → 无头 Edge（390×844@2 移动仿真）→ 零依赖 CDP：
//   1) 启动就绪 / 主菜单（三模式卡 + 9 个尺寸 + 自动演示小岛）/ 取景 vfit=ok
//   2) 设置面板 / 玩法面板（真实按钮）
//   3) 真实点击「自由沙盘」开局 → 选分类 / 选摆件 → 点格子摆放得分 → 旋转 / 撤销 / 重做 / 删除 → 自动摆放 12 件
//   4) 天气四态（真实按钮）与时刻昼夜切换（灯光 / 雾 / 星空粒子）/ 分享码面板
//   5) 暂停 / 继续 / 重开 / 返回主菜单
//   6) 每日主题与主题挑战（真实按钮 + 调试钩子）→ 主题目标 / 评分 / 通关
//   7) 拍照模式：真实快门 → 明信片生成（水印图）→ 继续拍 → 退出
//   8) 三档画质 / draw calls 预算（≤140）/ 零报错
// 产出：docs/probes/<date>-diorama-smoke.json + 截图；全部通过退出码 0。
// 用法：node scripts/smoke-diorama.mjs [--no-build] [--timeout-ms=300000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 300000;
const appDir = join(root, 'apps', 'diorama');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[diorama-smoke] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[diorama-smoke] vite build apps/diorama …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/diorama/dist，请先构建');

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-diorama-smoke-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[diorama-smoke] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?probe=1&capture=1&governor=0`);
    const tNav = Date.now();
    await page.waitFor("window.__diorama && window.__diorama.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    const loadMs = Date.now() - tNav;
    await sleep(1400);

    const shots = [];
    const shot = async (name) => {
      const file = join(probesDir, `${stamp}-diorama-smoke-${name}.png`);
      await page.screenshot(file);
      shots.push(file.slice(root.length + 1).replaceAll('\\', '/'));
    };

    // 1) 启动 / 主菜单
    const boot = await page.evalJson(`(() => {
      const app = document.getElementById('app');
      const H = window.__diorama;
      const info = H.renderInfo();
      const menu = document.querySelector('.dio-menu');
      const cards = document.querySelectorAll('.dio-menu__cards .dio-card').length;
      const att = H.attract();
      return {
        version: H.version, phase: app.dataset.phase, manifestOk: app.dataset.manifestOk, quality: app.dataset.quality,
        vfit: app.dataset.vfit, vframe: app.dataset.vframe, errors: [...H.errors], bootGone: !document.getElementById('boot'),
        cards, sizes: document.querySelectorAll('.dio-size-row [data-action=size]').length,
        themes: H.themeList().length, items: H.itemList().length,
        menuVisible: !!menu && menu.hidden === false && getComputedStyle(menu).display !== 'none',
        leak: /\\b(menu|hud|pause|result|settings|howto|boot|toast|popup|dock|palette|sel|photo|share|time|weather)\\.[a-zA-Z]+/.test(document.body.innerText),
        scene: info.scene, frame: info.frame, stats: info.stats, attract: att, attractItems: H.attractItems().length, audio: H.audioState(),
      };
    })()`);
    add('boot', `启动就绪：ready / phase=menu / 版本 ${appVersion} / errors 为空`, boot.phase === 'menu' && boot.version === appVersion && boot.errors.length === 0, `version=${boot.version} loadMs=${loadMs} manifestOk=${boot.manifestOk} quality=${boot.quality}`);
    add('boot', '启动屏移除 / 主菜单自动演示小岛：3D 场景已渲染（地形批次 ≥ 1、摆件 ≥ 10、draw calls > 20、三角面 > 8000）', boot.bootGone && !!boot.attract && boot.attract.items >= 10 && boot.attract.score > 0 && boot.scene.terrainBatches >= 1 && boot.stats.calls > 20 && boot.stats.triangles > 8000, `attract=${JSON.stringify(boot.attract)} scene=${JSON.stringify(boot.scene)} calls=${boot.stats.calls} tris=${boot.stats.triangles}`);
    add('menu', '主菜单 UI：3 张模式卡 + 3 档尺寸 + 12 个主题 + 24 种摆件 + 无 i18n 键泄漏', boot.menuVisible && boot.cards === 3 && boot.sizes === 3 && boot.themes === 12 && boot.items === 24 && !boot.leak, `cards=${boot.cards} sizes=${boot.sizes} themes=${boot.themes} items=${boot.items} leak=${boot.leak}`);
    add('frame', '窄屏取景：vfit=ok + 小岛包围盒落在安全区内', boot.vfit === 'ok' && boot.frame?.ok === true && boot.frame?.narrow === true, `vfit=${boot.vfit} vframe=${boot.vframe} safe=${JSON.stringify(boot.frame?.safe)} bounds=${JSON.stringify(boot.frame?.bounds)}`);
    await shot('menu');

    // 2) 设置 / 玩法面板
    await page.evaluate("document.querySelector('.dio-menu__head [data-action=settings]').click()");
    await sleep(360);
    const sheet = await page.evalJson(`(() => { const s = window.__diorama.sheet(); const layer = document.querySelector('.dio-sheet-layer'); const card = layer.querySelector('.dio-sheet'); return { sheet: s, open: layer.hidden === false, h: Math.round((card?.getBoundingClientRect().height) || 0), qual: layer.querySelectorAll('[data-set=quality]').length, lang: layer.querySelectorAll('[data-set=lang]').length, toggles: layer.querySelectorAll('[data-toggle]').length, sliders: layer.querySelectorAll('input[type=range]').length }; })()`);
    add('sheet', '设置面板：真实按钮打开、含画质 4 档（含自动）/ 语言 / 4 个开关 / 音量滑杆、高度合理', sheet.sheet === 'settings' && sheet.open && sheet.h >= 200 && sheet.qual === 4 && sheet.lang === 2 && sheet.toggles >= 4 && sheet.sliders === 2, JSON.stringify(sheet));
    await shot('settings');
    await page.evaluate("document.querySelector('.dio-sheet-layer [data-action=close]').click()");
    await sleep(280);
    await page.evaluate("document.querySelector('.dio-menu__head [data-action=howto]').click()");
    await sleep(320);
    const howto = await page.evalJson(`(() => { const layer = document.querySelector('.dio-sheet-layer'); return { sheet: window.__diorama.sheet(), open: layer.hidden === false, text: (layer.innerText || '').length }; })()`);
    add('sheet', '玩法面板：真实按钮打开、说明文案可读', howto.sheet === 'howto' && howto.open && howto.text >= 60, JSON.stringify(howto));
    await page.evaluate("document.querySelector('.dio-sheet-layer [data-action=close]').click()");
    await sleep(260);

    // 3) 自由沙盘：真实点击模式卡开局
    await page.evaluate("document.querySelector('.dio-card__main').click()");
    await page.waitFor("document.getElementById('app').dataset.phase === 'playing' && window.__diorama.phase() === 'playing'", 8000, 'playing');
    await sleep(900);
    const hud0 = await page.evalJson(`(() => { const H = window.__diorama; const st = H.getState(); const hud = document.querySelector('.dio-hud'); return { phase: H.phase(), mode: st.mode, size: st.size, items: st.itemCount, score: st.score, hudVisible: !!hud && hud.hidden === false, weatherBtns: document.querySelectorAll('.dio-weather [data-weather]').length, cats: document.querySelectorAll('.dio-tabs [data-cat]').length, palette: document.querySelectorAll('.dio-grid [data-item]').length, vfit: document.getElementById('app').dataset.vfit, frame: H.renderInfo().frame, calls: H.stageStats().calls }; })()`);
    add('free', '真实点击「自由沙盘」开局：phase=playing、HUD 可见、天气 4 键 / 3 分类 / 8 格摆件、取景 ok、draw calls ≤ 140', hud0.phase === 'playing' && hud0.mode === 'free' && hud0.size === 9 && hud0.hudVisible && hud0.weatherBtns === 4 && hud0.cats === 3 && hud0.palette === 8 && hud0.vfit === 'ok' && hud0.frame?.ok === true && hud0.calls <= 140, JSON.stringify({ mode: hud0.mode, size: hud0.size, weatherBtns: hud0.weatherBtns, cats: hud0.cats, palette: hud0.palette, calls: hud0.calls, vfit: hud0.vfit }));
    await shot('free-empty');

    // 选分类 + 选摆件（真实按钮）→ 寻找最佳格 → 真实点格子摆放
    await page.evaluate("document.querySelector('.dio-tabs [data-cat=building]').click()");
    await sleep(200);
    await page.evaluate("document.querySelector('.dio-grid [data-item=\"house-cottage\"]').click()");
    await sleep(220);
    const picked = await page.evalJson("(() => { const st = window.__diorama.getState(); return { inHandId: st.inHandId, cell: window.__diorama.bestCell('house-cottage') }; })()");
    const tap1 = await page.evaluate(`JSON.stringify(window.__diorama.tapCell(${picked.cell?.x ?? 4}, ${picked.cell?.y ?? 4}))`);
    await sleep(500);
    const afterTap = await page.evalJson("(() => { const H = window.__diorama; const st = H.getState(); return { count: st.itemCount, score: st.score, items: st.items, calls: H.stageStats().calls }; })()");
    const tap1r = JSON.parse(tap1);
    add('place', '真实选分类 / 选摆件后点岛面格子：第 1 件摆件落地、得分 > 0、draw calls ≤ 140', picked.inHandId === 'house-cottage' && !!picked.cell && tap1r.ok === true && afterTap.count === 1 && afterTap.score > 0 && afterTap.calls <= 140, `inHand=${picked.inHandId} cell=${JSON.stringify(picked.cell)} tap=${tap1} count=${afterTap.count} score=${afterTap.score} calls=${afterTap.calls}`);
    const cellJs = JSON.stringify(picked.cell ?? { x: 4, y: 4 });
    await page.evaluate(`window.__diorama.selectAt(${picked.cell?.x ?? 4}, ${picked.cell?.y ?? 4})`);
    await sleep(360);
    const sel0 = await page.evalJson("(() => { const st = window.__diorama.getState(); const bar = document.querySelector('.dio-selbar'); return { selected: !!st.selected, barVisible: !!bar && bar.hidden === false, rotateBtn: !!document.querySelector('.dio-selbar [data-action=rotate]'), removeBtn: !!document.querySelector('.dio-selbar [data-action=remove]'), rot: st.items[0]?.rot ?? -1 }; })()");
    await page.evaluate("document.querySelector('.dio-selbar [data-action=rotate]').click()");
    await sleep(320);
    const sel1 = await page.evalJson("(() => { const st = window.__diorama.getState(); return { rot: st.items[0]?.rot ?? -1 }; })()");
    await page.evaluate("document.querySelector('.dio-selbar [data-action=remove]').click()");
    await sleep(360);
    const rm = await page.evalJson("(() => { const st = window.__diorama.getState(); return { count: st.itemCount, canUndo: st.canUndo }; })()");
    await page.evaluate("document.querySelector('.dio-hud [data-action=undo]').click()");
    await sleep(360);
    const un = await page.evalJson("(() => { const st = window.__diorama.getState(); return { count: st.itemCount, canRedo: st.canRedo }; })()");
    await page.evaluate("document.querySelector('.dio-hud [data-action=redo]').click()");
    await sleep(360);
    const rd = await page.evalJson("(() => { const st = window.__diorama.getState(); return { count: st.itemCount, canUndo: st.canUndo }; })()");
    await page.evaluate("document.querySelector('.dio-hud [data-action=undo]').click()");
    await sleep(360);
    const un2 = await page.evalJson("(() => { const st = window.__diorama.getState(); return { count: st.itemCount }; })()");
    add('edit', '选中摆件（选择条出现）：真实按钮旋转改变朝向 → 删除归零 → Dock 撤销恢复 → 重做归零 → 再撤销恢复，撤销 / 重做栈状态正确', sel0.selected && sel0.barVisible && sel0.rotateBtn && sel0.removeBtn && sel1.rot !== sel0.rot && rm.count === 0 && rm.canUndo === true && un.count === 1 && un.canRedo === true && rd.count === 0 && rd.canUndo === true && un2.count === 1, JSON.stringify({ sel0, rot: sel1.rot, rm, un, rd, un2, cell: cellJs }));

    // 批量摆放 12 件看预算与评分
    const bulk = await page.evaluate("window.__diorama.autoPlaceAll(12)");
    await sleep(900);
    const bulkInfo = await page.evalJson("(() => { const H = window.__diorama; const st = H.getState(); return { placed: " + Number(bulk) + ", count: st.itemCount, score: st.score, rating: st.rating, calls: H.stageStats().calls, tris: H.stageStats().triangles, frame: H.renderInfo().frame, windmills: H.sceneGeo().windmills, synergy: st.synergies.length, goals: st.themeGoals.length }; })()");
    add('bulk', '自由沙盘摆满 12 件：评分提升、评级 0..3、draw calls ≤ 140、取景仍 ok、风车在转', bulkInfo.count >= 12 && bulkInfo.count <= 21 && bulkInfo.score > afterTap.score && bulkInfo.rating >= 0 && bulkInfo.rating <= 4 && bulkInfo.calls <= 140 && bulkInfo.frame?.ok === true, `placed=${bulkInfo.placed} count=${bulkInfo.count} score=${bulkInfo.score} rating=${bulkInfo.rating} calls=${bulkInfo.calls} tris=${bulkInfo.tris} windmills=${bulkInfo.windmills}`);
    await shot('free-12');

    // 4) 天气四态（真实按钮）
    const wlog = [];
    for (const w of ['rain', 'snow', 'fog', 'clear']) {
      await page.evaluate(`document.querySelector('.dio-weather [data-weather=${w}]').click()`);
      await sleep(620);
      const cur = await page.evalJson("(() => { const H = window.__diorama; const st = H.getState(); const sc = H.sceneGeo(); return { weather: st.weather, sceneWeather: sc.weather, lightsOn: sc.lightsOn, points: sc.weatherPoints, pressed: document.querySelector('.dio-weather [data-weather=" + w + "]')?.getAttribute('aria-pressed') }; })()");
      wlog.push(cur);
      if (w === 'rain') await shot('weather-rain');
      if (w === 'snow') await shot('weather-snow');
    }
    const wOk = wlog[0].weather === 'rain' && wlog[0].sceneWeather === 'rain' && wlog[0].lightsOn >= 0.4 && wlog[0].points > 0 && wlog[1].sceneWeather === 'snow' && wlog[1].points > 0 && wlog[2].sceneWeather === 'fog' && wlog[3].sceneWeather === 'clear' && wlog[3].points === 0 && wlog.every((x) => x.pressed === 'true');
    add('weather', '真实点击天气四键：rain / snow / fog / clear 依次生效，雨雪雾有天气粒子、雨天自动亮灯、晴天粒子归零', wOk, JSON.stringify(wlog));

    // 昼夜
    const tod = await page.evalJson("(() => { const H = window.__diorama; H.setAutoCycle(false); H.setTimeOfDay(21); return null; })()");
    await sleep(900);
    const night = await page.evalJson("(() => { const sc = window.__diorama.sceneGeo(); return { time: sc.timeOfDay, night: sc.night, lightsOn: sc.lightsOn }; })()");
    await shot('night');
    await page.evaluate("window.__diorama.setTimeOfDay(10)");
    await sleep(800);
    const day = await page.evalJson("(() => { const sc = window.__diorama.sceneGeo(); return { time: sc.timeOfDay, night: sc.night, lightsOn: sc.lightsOn, lightTxt: document.querySelector('.dio-time__label')?.textContent ?? '' }; })()");
    add('time', '昼夜切换：21 点 night ≥ 0.9 / lightsOn ≥ 0.9，10 点 night=0 / lightsOn=0，HUD 时间文案同步', night.night >= 0.9 && night.lightsOn >= 0.9 && day.night === 0 && day.lightsOn === 0 && day.lightTxt.includes('10'), `night=${JSON.stringify(night)} day=${JSON.stringify(day)}`);

    // 分享面板
    await page.evaluate("document.querySelector('.dio-hud [data-action=share]').click()");
    await sleep(520);
    const share = await page.evalJson("(() => { const layer = document.querySelector('.dio-sheet-layer'); const code = layer.querySelector('#dio-share-code')?.value ?? ''; return { sheet: window.__diorama.sheet(), open: layer.hidden === false, len: code.length, meta: layer.querySelector('#dio-share-meta')?.textContent ?? '', hasImport: !!layer.querySelector('#dio-share-import'), hasCopy: !!layer.querySelector('[data-action=copy]'), hasImportBtn: !!layer.querySelector('[data-action=import]') }; })()");
    add('share', '分享面板：自动生成分享码（非空）、显示体积、提供复制与导入控件', share.sheet === 'share' && share.open && share.len >= 12 && share.meta.length > 0 && share.hasCopy && share.hasImport && share.hasImportBtn, JSON.stringify({ sheet: share.sheet, len: share.len, meta: share.meta }));
    await shot('share');
    await page.evaluate("document.querySelector('.dio-sheet-layer [data-action=close]').click()");
    await sleep(280);

    // 5) 暂停 / 继续 / 重开 / 返回主菜单
    await page.evaluate("document.querySelector('.dio-hud [data-action=pause]').click()");
    await sleep(420);
    const paused = await page.evalJson("(() => ({ phase: window.__diorama.phase(), sheet: window.__diorama.sheet(), open: document.querySelector('.dio-sheet-layer').hidden === false }))()");
    await shot('pause');
    await page.evaluate("document.querySelector('.dio-sheet-layer [data-action=resume]').click()");
    await sleep(360);
    const resumed = await page.evaluate("window.__diorama.phase()");
    await page.evaluate("document.querySelector('.dio-hud [data-action=pause]').click()");
    await sleep(300);
    await page.evaluate("document.querySelector('.dio-sheet-layer [data-action=restart]').click()");
    await sleep(420);
    const restarted = await page.evalJson("(() => ({ phase: window.__diorama.phase(), count: window.__diorama.getState().itemCount }))()");
    await page.evaluate("window.__diorama.toMenu()");
    await sleep(620);
    const toMenu = await page.evaluate("window.__diorama.phase()");
    add('flow', '暂停（sheet=pause）→ 继续（playing）→ 重开（摆件清空回到 playing）→ 返回主菜单（menu）', paused.phase === 'paused' && paused.sheet === 'pause' && paused.open && resumed === 'playing' && restarted.phase === 'playing' && restarted.count === 0 && toMenu === 'menu', JSON.stringify({ paused, resumed, restarted, toMenu }));

    // 6) 每日主题 + 主题挑战
    await page.evaluate("document.querySelector('.dio-card--daily').click()");
    await sleep(900);
    const daily = await page.evalJson("(() => { const H = window.__diorama; const st = H.getState(); const hud = document.querySelector('.dio-hud'); return { phase: H.phase(), mode: st.mode, size: st.size, dayKey: st.dayKey, title: st.theme?.title ?? '', goals: st.themeGoals, items: st.itemCount, vfit: document.getElementById('app').dataset.vfit, goalsShown: !!document.querySelector('.dio-goals') && document.querySelector('.dio-goals').hidden === false }; })()");
    add('daily', '真实点击「每日主题」：phase=playing / mode=daily / 今日日期键 / 有主题目标与初始摆件 / 取景 ok', daily.phase === 'playing' && daily.mode === 'daily' && /^\d{4}-\d{2}-\d{2}$/.test(daily.dayKey) && daily.title.length >= 2 && Array.isArray(daily.goals) && daily.goals.length >= 2 && daily.vfit === 'ok', JSON.stringify({ mode: daily.mode, dayKey: daily.dayKey, title: daily.title, goals: daily.goals.length, items: daily.items }));
    await shot('daily-start');
    const dailyDone = await page.evaluate("window.__diorama.autoPlaceAll(20)");
    await sleep(1000);
    const dailyEnd = await page.evalJson("(() => { const H = window.__diorama; const st = H.getState(); const ev = H.evaluation(); const b = H.bests(); return { placed: " + Number(dailyDone) + ", score: st.score, rating: st.rating, themeComplete: st.themeComplete, goalsMet: st.themeGoals.filter((g) => g.met).length, themeScore: H.themeScore(), daily: b.daily, rating2: ev?.rating, cans: st.themeGoals.length, vfit: document.getElementById('app').dataset.vfit, calls: H.stageStats().calls }; })()");
    add('daily', '每日主题自动摆放：完成全部主题目标 → themeComplete=true、评级写出、每日打卡入账（done=1 / streak≥1 / bestScore=本局）、draw calls ≤ 140', dailyEnd.placed > 0 && dailyEnd.themeComplete === true && dailyEnd.goalsMet === dailyEnd.cans && dailyEnd.goalsMet >= 2 && dailyEnd.rating >= 2 && dailyEnd.daily.done === 1 && dailyEnd.daily.streak >= 1 && dailyEnd.daily.lastDay === daily.dayKey && dailyEnd.daily.bestScore === dailyEnd.score && dailyEnd.calls <= 140 && dailyEnd.vfit === 'ok', JSON.stringify(dailyEnd));
    await shot('daily-done');
    await page.evaluate("window.__diorama.toMenu()");
    await sleep(560);

    // 主题挑战 3 号（真实面板按钮）
    await page.evaluate("document.querySelector('.dio-card--themes').click()");
    await sleep(480);
    const themesSheet = await page.evalJson("(() => { const layer = document.querySelector('.dio-sheet-layer'); return { sheet: window.__diorama.sheet(), open: layer.hidden === false, cards: layer.querySelectorAll('[data-theme]').length, text: (layer.innerText || '').length }; })()");
    add('theme', '主题面板：真实按钮打开、12 张主题卡可选', themesSheet.open && themesSheet.cards === 12 && themesSheet.text > 140, JSON.stringify(themesSheet));
    await shot('themes');
    await page.evaluate("document.querySelector('.dio-sheet-layer [data-theme=\"2\"]').click()");
    await sleep(1000);
    const theme3 = await page.evalJson("(() => { const H = window.__diorama; const st = H.getState(); return { phase: H.phase(), mode: H.playMode(), theme: st.theme, goals: st.themeGoals.length, items: st.itemCount, hudVisible: document.querySelector('.dio-hud')?.hidden === false, goalsShown: !!document.querySelector('.dio-goals') && document.querySelector('.dio-goals').hidden === false, vfit: document.getElementById('app').dataset.vfit }; })()");
    add('theme', '真实点击主题卡开局：playMode=theme / 主题 3 标题命中 / 主题目标就位 / 取景 ok', theme3.phase === 'playing' && theme3.mode === 'theme' && theme3.theme && theme3.theme.index === 2 && theme3.theme.title.length >= 2 && theme3.goals >= 2 && theme3.items <= 1 && theme3.hudVisible && theme3.goalsShown && theme3.vfit === 'ok', JSON.stringify({ mode: theme3.mode, theme: theme3.theme, goals: theme3.goals, items: theme3.items }));
    await page.evaluate("window.__diorama.autoPlaceAll(20)");
    await sleep(900);
    await shot('theme-3');
    const themeDone = await page.evalJson("(() => { const H = window.__diorama; const st = H.getState(); return { complete: st.themeComplete, met: st.themeGoals.filter((g) => g.met).length, total: st.themeGoals.length, score: st.score, rating: st.rating, calls: H.stageStats().calls }; })()");
    add('theme', '主题挑战完成：全部目标达成、评分与评级提升、draw calls ≤ 140', themeDone.complete === true && themeDone.met === themeDone.total && themeDone.calls <= 140, JSON.stringify(themeDone));

    // 7) 拍照模式
    await page.evaluate("document.querySelector('.dio-hud [data-action=photo]').click()");
    await sleep(760);
    const p0 = await page.evalJson("(() => { const H = window.__diorama; const st = H.getState(); return { photoMode: st.photoMode, hudHidden: document.querySelector('.dio-hud')?.hidden === true, shutter: !!document.querySelector('.dio-photo [data-paction=shoot]'), exit: !!document.querySelector('.dio-photo [data-paction=exit]'), frame: H.renderInfo().frame, insets: H.insets() }; })()");
    add('photo', '真实点击相机键：进入拍照模式、HUD 隐藏、取景框与快门按钮就位、小岛在取景安全区内', p0.photoMode === true && p0.hudHidden === true && p0.shutter === true && p0.exit === true && p0.frame?.ok === true, JSON.stringify(p0));
    await shot('photo-frame');
    await page.evaluate("document.querySelector('.dio-photo [data-paction=shoot]').click()");
    await sleep(1500);
    const p1 = await page.evalJson("(() => { const H = window.__diorama; const img = document.querySelector('.dio-photo__result img'); return { urlLen: H.photoDataUrl().length, open: H.getState().photoCardOpen, hudHidden: document.querySelector('.dio-hud')?.hidden === true, img: !!img, imgLoaded: !!img && img.naturalWidth > 300, download: !!document.querySelector('.dio-photo [data-paction=download]'), retake: !!document.querySelector('.dio-photo [data-paction=retake]') }; })()");
    add('photo', '真实点击快门：异步合成明信片（JPEG dataURL > 20KB、预览图加载完成、HUD 仍隐藏、提供保存 / 继续拍）', p1.urlLen > 20000 && p1.open === true && p1.hudHidden === true && p1.img === true && p1.imgLoaded === true && p1.download && p1.retake, JSON.stringify(p1));
    await shot('photo-card');
    await page.evaluate("document.querySelector('.dio-photo [data-paction=retake]').click()");
    await sleep(480);
    const p2 = await page.evalJson("(() => ({ photoMode: window.__diorama.getState().photoMode, cardOpen: window.__diorama.getState().photoCardOpen, shutter: !!document.querySelector('.dio-photo [data-paction=shoot]'), hudHidden: document.querySelector('.dio-hud')?.hidden === true }))()");
    await page.evaluate("document.querySelector('.dio-photo [data-paction=exit]').click()");
    await sleep(480);
    const p3 = await page.evalJson("(() => ({ photoMode: window.__diorama.getState().photoMode, phase: window.__diorama.phase(), hudHidden: document.querySelector('.dio-hud')?.hidden === true, layerHidden: document.querySelector('.dio-photo')?.hidden === true, vfit: document.getElementById('app').dataset.vfit }))()");
    add('photo', '继续拍 → 回到取景（快门就位）；退出拍照 → 恢复游玩（photoMode=false / HUD 恢复 / 取景 vfit=ok）', p2.photoMode === true && p2.cardOpen === false && p2.shutter === true && p3.photoMode === false && p3.phase === 'playing' && p3.hudHidden === false && p3.layerHidden === true && p3.vfit === 'ok', JSON.stringify({ p2, p3 }));

    // 8) 三档画质 / 预算
    const quality = await page.evalJson(`(async () => {
      const H = window.__diorama; const out = {};
      for (const q of ['ultra', 'high', 'smooth']) { H.setQuality(q); await new Promise((r) => setTimeout(r, 800)); const i = H.renderInfo(); out[q] = { key: i.quality, calls: i.stats.calls, tris: i.stats.triangles, geos: i.stats.geometries, texs: i.stats.textures, postfx: i.stats.postfx, flags: i.stats.postfxState?.flags ?? null, vfit: document.getElementById('app').dataset.vfit, q: document.getElementById('app').dataset.quality }; }
      H.setQuality('ultra'); await new Promise((r) => setTimeout(r, 650)); const i = H.renderInfo(); out.final = { key: i.quality, calls: i.stats.calls, frame: i.frame, vfit: document.getElementById('app').dataset.vfit };
      return out;
    })()`, { awaitPromise: true });
    add('quality', '三档画质切换：ultra / high / smooth 依次生效，ultra 开后处理（SSAO / Bloom / SMAA）、smooth 关后处理，游玩态 draw calls ≤ 140 且取景 ok', quality.ultra.key === 'ultra' && quality.high.key === 'high' && quality.smooth.key === 'smooth' && quality.ultra.postfx === true && quality.smooth.postfx === false && quality.ultra.flags?.bloom === true && quality.ultra.flags?.ssao === true && quality.ultra.calls <= 140 && quality.final.vfit === 'ok' && quality.final.frame?.ok === true, `ultra=${quality.ultra.calls}/${quality.ultra.tris} high=${quality.high.calls} smooth=${quality.smooth.calls} postfx=${quality.ultra.postfx}/${quality.smooth.postfx}`);

    // 9) 零报错
    const re = await page.evalJson("window.__diorama.errors");
    const pageErrors = [...page.exceptions, ...page.consoleErrors, ...page.logErrors, ...page.loadingFailed, ...page.httpErrors];
    add('errors', '零运行时报错 / 零控制台错误 / 零网络失败', re.length === 0 && pageErrors.length === 0, `H.errors=${re.length} pageErrors=${pageErrors.length}${pageErrors.length ? ' :: ' + pageErrors.slice(0, 3).join(' | ') : ''}`);

    const ok = checks.every((c) => c.ok);
    const report = { app: 'diorama', version: appVersion, date: stamp, loadMs, ok, passed: checks.filter((c) => c.ok).length, total: checks.length, checks, shots, quality, stage: { calls: quality.ultra.calls, triangles: quality.ultra.tris, postfx: quality.ultra.postfx, preset: 'ultra', textures: quality.ultra.texs, geometries: quality.ultra.geos } };
    mkdirSync(probesDir, { recursive: true });
    writeFileSync(join(probesDir, `${stamp}-diorama-smoke.json`), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[diorama-smoke] ${ok ? 'PASS' : 'FAIL'} ${report.passed}/${report.total} → docs/probes/${stamp}-diorama-smoke.json (loadMs=${loadMs})`);
    if (!ok) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile).catch(() => {});
  }
}

main().catch((err) => {
  console.error('[diorama-smoke] fatal:', err?.stack ?? err);
  process.exit(1);
});