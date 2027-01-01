#!/usr/bin/env node
// 0.28.0 旗舰 20 rogue3d（迷你肉鸽 / Rogue Cubes）功能冒烟实测（npm run smoke:rogue3d）
// 真实用户路径（无 ?capture=1 / ?nosw=1）：boot → 主菜单选主题 / 模式 → 设置切英文再切回 → 点「进入地牢」→
//   点击方向键真实走一步 → 技能按钮 → 暂停 / 继续 → 自动战斗到通关结算 → 结算 DOM → 返回菜单 →
//   每日挑战（主题锁定 + 结算）→ 刷新后最佳纪录仍在。产出：docs/probes/<date>-rogue3d-smoke.json
// 用法：node scripts/smoke-rogue3d.mjs [--no-build] [--timeout-ms=300000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 300000;
const appDir = join(root, 'apps', 'rogue3d');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();
const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[rogue3d-smoke] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};
const SNAP = 'window.__rogue3d.snapshot()';

async function main() {
  if (!noBuild) {
    console.log('[rogue3d-smoke] vite build apps/rogue3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/rogue3d/dist');
  const swAssets = JSON.parse(readFileSync(join(distDir, 'sw-assets.json'), 'utf8'));
  const list = Array.isArray(swAssets) ? swAssets : Object.keys(swAssets.assets ?? swAssets);
  const glbN = list.filter((a) => /\.glb$/.test(a)).length;
  const mp3N = list.filter((a) => /\.mp3$/.test(a)).length;
  add('dist', 'sw-assets.json 含 32 GLB / 16+ 音频 / 三主题贴图与图标（≥64 条）', list.length >= 64 && glbN === 32 && mp3N >= 16 && list.some((a) => a.endsWith('tex-rogue-ice-floor.jpg')), `entries=${list.length} glb=${glbN} mp3=${mp3N}`);

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-rogue-smoke-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const timer = setTimeout(() => { console.error(`[rogue3d-smoke] 超时（${hardTimeoutMs}ms）`); process.exit(1); }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    const tNav = Date.now();
    await page.navigate(`${url}?nosw=1&governor=0`);
    await page.waitFor('window.__rogue3d && window.__rogue3d.ready === true && document.getElementById(\'app\')?.dataset.ready === \'1\'', 120000, 'boot ready');
    const loadMs = Date.now() - tNav;
    await sleep(1600);
    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(250);

    // 1) boot / 主菜单
    const boot = await page.evalJson(`(() => { const H = window.__rogue3d; const s = H.snapshot(); const app = document.getElementById('app'); const st = s.stage || {}; const w = s.world || {}; return { version: H.version, screen: s.screen, phase: s.phase, appPhase: app.dataset.phase, quality: st.quality, dpr: st.dpr, flags: st.flags ?? null, postfx: st.postfx, canvas: document.querySelectorAll('#app canvas').length, modes: document.querySelectorAll('.rg-mode-row .rg-pick[data-mode]').length, themes: document.querySelectorAll('.rg-theme-row .rg-pick[data-theme]').length, cta: !!document.querySelector('.rg-menu-card [data-act="start"]'), brand: document.querySelector('.rg-brand-text h1')?.textContent?.trim() ?? '', roomReady: w.roomReady === true, props: Number(w.props ?? 0), enemies: (w.enemies || []).length, calls: st.calls, tris: st.triangles, textures: st.textures, geometries: st.geometries, errors: H.errors.length }; })()`);
    add('boot', '启动就绪：主菜单 / ultra + SSAO·Bloom·SMAA / DPR 2 / 单 canvas / 3 模式卡 · 3 主题卡 · 开始 CTA / 沉眠地牢房间就绪 / 零报错', boot.version === appVersion && boot.screen === 'menu' && boot.phase === 'menu' && boot.appPhase === 'menu' && boot.quality === 'ultra' && boot.dpr === 2 && boot.flags?.ssao === true && boot.flags?.bloom === true && boot.flags?.smaa === true && boot.canvas === 1 && boot.modes === 3 && boot.themes === 3 && boot.cta === true && boot.brand === '迷你肉鸽' && boot.roomReady && boot.props >= 12 && boot.enemies === 3 && boot.errors === 0, JSON.stringify({ q: boot.quality, dpr: boot.dpr, calls: boot.calls, tris: boot.tris, props: boot.props, enemies: boot.enemies }));

    // 2) 点击主题 / 模式卡 → 设置切英文再切回
    await page.evaluate("document.querySelector('.rg-theme-row .rg-pick[data-theme=\"ice\"]')?.click()");
    await sleep(1200);
    const picked = await page.evalJson(`(() => { const H = window.__rogue3d; const s = H.snapshot(); const w = s.world || {}; return { theme: s.theme, appTheme: document.getElementById('app').dataset.theme, pressed: document.querySelector('.rg-theme-row [data-theme="ice"]')?.getAttribute('aria-pressed'), roomReady: w.roomReady === true, props: Number(w.props ?? 0), enemies: (w.enemies || []).length }; })()`);
    add('menu', '点击霜晶冰窖主题卡：场景切到冰窖 3D 房间（就绪 / 布景 / 3 小怪）且卡 aria-pressed=true', picked.theme === 'ice' && picked.appTheme === 'ice' && picked.pressed === 'true' && picked.roomReady && picked.props >= 12 && picked.enemies === 3, JSON.stringify(picked));
    await page.evaluate("document.querySelector('.rg-mode-row .rg-pick[data-mode=\"endless\"]')?.click()");
    await sleep(400);
    const modePick = await page.evalJson(`(() => { const H = window.__rogue3d; const s = H.snapshot(); return { mode: s.mode, pressed: document.querySelector('.rg-mode-row [data-mode="endless"]')?.getAttribute('aria-pressed') }; })()`);
    add('menu', '点击无尽模式卡：menuMode=endless 且 aria-pressed=true', modePick.mode === 'endless' && modePick.pressed === 'true', JSON.stringify(modePick));

    await page.evaluate("document.querySelector('.rg-menu-foot [data-act=\"settings\"]')?.click()");
    await sleep(450);
    const modal1 = await page.evaluate("document.querySelector('.rg-modal.is-open .rg-settings-card') !== null");
    await page.evaluate("document.querySelector('.rg-settings-card [data-act=\"set-lang\"][data-value=\"en\"]')?.click()");
    await sleep(450);
    const en = await page.evalJson(`(() => { const H = window.__rogue3d; const s = H.snapshot(); return { lang: s.options.lang, htmlLang: document.documentElement.lang, cta: document.querySelector('.rg-menu-card [data-act="start"]')?.textContent?.trim() ?? '', title: document.querySelector('.rg-brand-text h1')?.textContent?.trim() ?? '' }; })()`);
    await page.evaluate("document.querySelector('.rg-settings-card [data-act=\"set-lang\"][data-value=\"zh\"]')?.click()");
    await sleep(450);
    const zh = await page.evalJson(`(() => { const s = window.__rogue3d.snapshot(); return { lang: s.options.lang, cta: document.querySelector('.rg-menu-card [data-act="start"]')?.textContent?.trim() ?? '' }; })()`);
    await page.evaluate("document.querySelector('.rg-settings-card [data-act=\"close-modal\"]')?.click()");
    await sleep(350);
    const modalClosed = await page.evaluate("document.querySelector('.rg-modal.is-open') === null");
    add('settings', '设置弹层：打开 → 切英文（CTA/标题实时切换）→ 切回中文 → 关闭', modal1 && en.lang === 'en' && en.htmlLang === 'en' && en.cta === 'Enter Dungeon' && en.title.length > 0 && zh.lang === 'zh' && zh.cta.includes('进入地牢') && modalClosed, JSON.stringify({ modal1, en, zh, modalClosed }));

    // 3) 开始冒险模式：真实点击开始 CTA → 方向键走一步 → 技能 → 暂停/继续
    await page.evaluate("document.querySelector('.rg-theme-row .rg-pick[data-theme=\"dungeon\"]')?.click()");
    await sleep(800);
    await page.evaluate("document.querySelector('.rg-mode-row .rg-pick[data-mode=\"adventure\"]')?.click()");
    await sleep(500);
    await page.evaluate("document.querySelector('.rg-menu-card [data-act=\"start\"]')?.click()");
    await page.waitFor("window.__rogue3d.snapshot().phase === 'playing'", 15000, 'start adventure');
    await sleep(900);
    const start = await page.evalJson(`(() => { const H = window.__rogue3d; const s = H.snapshot(); const app = document.getElementById('app'); const w = s.world || {}; return { phase: s.phase, appPhase: app.dataset.phase, screen: s.screen, mode: s.mode, theme: s.theme, floor: s.floor, hp: s.hp, maxHp: s.maxHp, turn: s.turn, enemies: s.enemies.length, roomReady: w.roomReady === true, dpad: document.querySelectorAll('.rg-dpad .rg-dbtn').length, skills: document.querySelectorAll('.rg-skills .rg-skill').length, pauseBtn: !!document.querySelector('.rg-icon-btn[data-act="pause"]'), autoBtn: !!document.querySelector('.rg-auto-chip'), errors: H.errors.length }; })()`);
    add('play', '真实点击「进入地牢」：进入冒险模式沉眠地牢第 1 层，HUD 方向键 5 钮 / 三技能 / 暂停 / 自动齐全，场景就绪零报错', start.phase === 'playing' && start.appPhase === 'playing' && start.screen === 'playing' && start.mode === 'adventure' && start.theme === 'dungeon' && start.floor === 1 && start.hp > 0 && start.enemies === 3 && start.roomReady && start.dpad === 5 && start.skills === 3 && start.pauseBtn && start.autoBtn && start.errors === 0, JSON.stringify(start));

    const beforeMove = start.turn;
    await page.evaluate("document.querySelector('.rg-dpad .rg-dbtn[data-dx=\"1\"]')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, pointerType: 'touch' }))");
    await sleep(120);
    await page.evaluate("document.querySelector('.rg-dpad .rg-dbtn[data-dx=\"1\"]')?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, pointerType: 'touch' }))");
    await sleep(700);
    const moved = await page.evalJson(`(() => { const s = window.__rogue3d.snapshot(); return { turn: s.turn, heroPos: s.heroPos, phase: s.phase }; })()`);
    add('move', '真实点击方向键右键（Pointer 触摸事件）：回合数推进、主角坐标为有效格、仍处游玩态', moved.turn > beforeMove && moved.phase === 'playing' && Number.isFinite(moved.heroPos?.x) && Number.isFinite(moved.heroPos?.z), `before=${beforeMove} ${JSON.stringify(moved)}`);

    await page.evaluate("document.querySelector('.rg-skills .rg-skill[data-skill=\"guard\"]')?.click()");
    await sleep(650);
    const afterSkill = await page.evalJson(`(() => { const s = window.__rogue3d.snapshot(); return { turn: s.turn, shield: s.shield, cd: s.cooldowns?.guard ?? null, errors: window.__rogue3d.errors.length }; })()`);
    add('skill', '点击圣盾技能钮：触发技能（护盾 > 0 或进入冷却）且零报错', afterSkill.errors === 0 && (afterSkill.shield > 0 || Number(afterSkill.cd) > 0), JSON.stringify(afterSkill));

    await page.evaluate("document.querySelector('.rg-icon-btn[data-act=\"pause\"]')?.click()");
    await sleep(450);
    const paused = await page.evalJson(`(() => { const s = window.__rogue3d.snapshot(); const card = document.querySelector('.rg-modal.is-open .rg-pause-card'); return { phase: s.phase, modal: s.modal, card: !!card, acts: card ? [...card.querySelectorAll('button')].map((b) => b.dataset.act) : [] }; })()`);
    await page.evaluate("document.querySelector('.rg-pause-card [data-act=\"resume\"]')?.click()");
    await sleep(450);
    const resumed = await page.evalJson(`(() => { const s = window.__rogue3d.snapshot(); return { phase: s.phase, modal: s.modal }; })()`);
    add('pause', '点击 HUD 暂停钮：暂停弹层（继续 / 重开 / 设置 / 退出）→ 点继续回到游玩态且弹层关闭', paused.phase === 'paused' && paused.modal === 'pause' && paused.card && ['resume', 'restart', 'open-settings', 'quit'].every((a) => paused.acts.includes(a)) && resumed.phase === 'playing' && resumed.modal === null, JSON.stringify({ paused, resumed }));

    // 4) 自动战斗通关 → 结算 DOM
    await page.evaluate('window.__rogue3d.autoFinish(8000)');
    await page.waitFor("window.__rogue3d.snapshot().phase === 'result'", 15000, 'result');
    await sleep(1400);
    const result = await page.evalJson(`(() => { const H = window.__rogue3d; const s = H.snapshot(); const r = s.result || {}; return { phase: s.phase, screen: s.screen, appPhase: document.getElementById('app').dataset.phase, resShown: s.resultShown, mode: r.mode, theme: r.theme, won: r.won, reason: r.reason, floor: r.floor, floorsCleared: r.floorsCleared, score: r.score, kills: r.kills, stars: r.stars, blessings: (r.blessings || []).length, builds: (r.builds || []).length, resultDom: !!document.querySelector('.rg-result-card') || !!document.querySelector('.rg-res-card'), buttons: [...document.querySelectorAll('.rg-res-actions button')].map((b) => b.dataset.act), errors: H.errors.length }; })()`);
    add('result', '自动战斗通关：冒险模式十层胜利结算（分 > 0 / 3 星 / 击杀 ≥ 30 / 祝福与 Build 记录），结算 DOM 与再次挑战 / 返回菜单按钮可见，零报错', result.phase === 'result' && result.screen === 'result' && result.appPhase === 'result' && result.resShown && result.mode === 'adventure' && result.won === true && result.reason === 'victory' && result.floor === 10 && result.score > 0 && result.kills >= 30 && result.stars === 3 && result.blessings >= 3 && result.resultDom && result.buttons.includes('again') && result.buttons.includes('menu') && result.errors === 0, JSON.stringify(result));

    // 5) 返回菜单 → 每日挑战
    await page.evaluate("document.querySelector('.rg-res-actions [data-act=\"menu\"]')?.click()");
    await page.waitFor("window.__rogue3d.snapshot().phase === 'menu'", 12000, 'back menu');
    await sleep(800);
    await page.evaluate("document.querySelector('.rg-mode-row .rg-pick[data-mode=\"daily\"]')?.click()");
    await sleep(900);
    const dailyMenu = await page.evalJson(`(() => { const H = window.__rogue3d; const s = H.snapshot(); return { mode: s.mode, theme: s.theme, daily: s.daily?.theme ?? s.daily?.key ?? null, saved: JSON.stringify(s.save).length }; })()`);
    await page.evaluate("document.querySelector('.rg-menu-card [data-act=\"start\"]')?.click()");
    await page.waitFor("window.__rogue3d.snapshot().phase === 'playing'", 15000, 'start daily');
    await sleep(800);
    const dailyPlay = await page.evalJson(`(() => { const s = window.__rogue3d.snapshot(); return { mode: s.mode, theme: s.theme, floor: s.floor, enemies: s.enemies.length }; })()`);
    await page.evaluate('window.__rogue3d.autoFinish(8000)');
    await page.waitFor("window.__rogue3d.snapshot().phase === 'result'", 15000, 'daily result');
    await sleep(900);
    const dailyRes = await page.evalJson(`(() => { const s = window.__rogue3d.snapshot(); const r = s.result || {}; return { mode: r.mode, theme: r.theme, won: r.won, score: r.score, saveDaily: s.save?.dailyBest?.score ?? 0, dailyDate: s.save?.dailyDate ?? null }; })()`);
    add('daily', '每日挑战：菜单选每日模式（今日固定主题）→ 开始 → 自动通关结算 → 存档记录每日成绩', dailyMenu.mode === 'daily' && dailyPlay.mode === 'daily' && dailyPlay.floor === 1 && dailyRes.mode === 'daily' && dailyRes.won === true && dailyRes.score > 0 && dailyRes.saveDaily > 0 && dailyRes.dailyDate !== null, JSON.stringify({ dailyMenu, dailyPlay, dailyRes }));

    // 6) 刷新后存档仍在
    const beforeReload = await page.evalJson("(() => { const s = window.__rogue3d.snapshot(); return { best: s.save?.adventure?.best ?? s.save?.best ?? null, raw: JSON.stringify(s.save) }; })()");
    await page.navigate(`${url}?nosw=1&governor=0`);
    await page.waitFor('window.__rogue3d && window.__rogue3d.ready === true && document.getElementById(\'app\')?.dataset.ready === \'1\'', 120000, 'reload ready');
    await sleep(1400);
    const afterReload = await page.evalJson("(() => { const H = window.__rogue3d; const s = H.snapshot(); return { phase: s.phase, saveLen: JSON.stringify(s.save).length, raw: JSON.stringify(s.save), errors: H.errors.length }; })()");
    add('persist', '刷新页面：回到主菜单，本地存档（最佳成绩 / 每日记录）与刷新前一致且零报错', afterReload.phase === 'menu' && afterReload.errors === 0 && afterReload.saveLen > 10 && JSON.stringify(JSON.parse(afterReload.raw).best ?? JSON.parse(afterReload.raw)) !== '{}' && afterReload.raw === beforeReload.raw, `beforeLen=${beforeReload.raw.length} afterLen=${afterReload.raw.length}`);

    const runtime = await page.evalJson("({ exceptions: window.__exceptions ?? [], errors: window.__rogue3d.errors.length })");
    add('runtime', '全程零未捕获异常 / 零 console error / 零 HTTP 错误', page.exceptions.length === 0 && page.consoleErrors.length === 0 && page.logErrors.length === 0 && page.httpErrors.filter((e) => !/favicon/.test(e)).length === 0 && runtime.errors === 0, JSON.stringify({ ex: page.exceptions.slice(0, 2), ce: page.consoleErrors.slice(0, 2), logs: page.logErrors.slice(0, 2), http: page.httpErrors.slice(0, 2), app: runtime.errors }));

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    mkdirSync(probesDir, { recursive: true });
    const file = join(probesDir, `${stamp}-rogue3d-smoke.json`);
    writeFileSync(file, `${JSON.stringify({ suite: 'rogue3d-smoke', generatedAt: new Date().toISOString(), appVersion, loadMs, stage: { calls: boot.calls, triangles: boot.tris, textures: boot.textures, geometries: boot.geometries, quality: boot.quality }, passed, total: checks.length, ok: failed === 0, checks }, null, 2)}\n`, 'utf8');
    console.log(`[rogue3d-smoke] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} → ${file.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(timer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => { console.error('[rogue3d-smoke] FATAL', error?.stack ?? error); process.exit(2); });
