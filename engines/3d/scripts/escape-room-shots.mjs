#!/usr/bin/env node
// 0.19.0 旗舰 11 escape-room（密室开门 / One Room Out 3D）截图矩阵（npm run shots:escape-room）
// 真实画面：主菜单、三主题房间游玩、线索弹卡、密码盘、结算、设置、玩法、章节选择、横屏、平板、high 档。
// 产出：docs/shots/escape-room/*.png（其中 390x844-ultra.png 为旗舰登记表主图）+ metrics.json。
// 用法：node scripts/escape-room-shots.mjs [--no-build]

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, openPage, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const appDir = join(root, 'apps', 'escape-room');
const distDir = join(appDir, 'dist');
const outDir = join(root, 'docs', 'shots', 'escape-room');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;

const SAMPLE_STATS = `(() => {
  const c = document.querySelector('#app canvas');
  if (!c) return null;
  const S = 96;
  const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(c, 0, 0, S, S);
  const d = ctx.getImageData(0, 0, S, S).data;
  let sum = 0, sum2 = 0, sat = 0, blown = 0; const n = S * S;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    sum += y; sum2 += y * y;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    sat += mx > 0 ? (mx - mn) / mx : 0;
    if (r >= 250 && g >= 250 && b >= 250) blown += 1;
  }
  const mean = sum / n; const sd = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
  return { mean: +mean.toFixed(1), sd: +sd.toFixed(1), saturation: +(sat / n).toFixed(3), blownPct: +((blown / n) * 100).toFixed(2) };
})()`;

const INFO_EXPR = `(() => {
  const H = window.__escape; const app = document.getElementById('app');
  const s = H.getState(); const st = H.stageStats(); const si = H.sceneInfo();
  return {
    state: s ? { phase: s.phase, appPhase: s.appPhase, mode: s.mode, levelId: s.levelId, theme: s.theme, timeLeftMs: Math.round(s.timeLeftMs), elapsedMs: Math.round(s.elapsedMs), score: s.score, cluesSeen: s.cluesSeen.length, roomsCleared: s.roomsCleared } : null,
    scene: si, stats: { calls: st.calls, triangles: st.triangles, geometries: st.geometries, textures: st.textures, quality: st.quality ?? st.qualityKey, dpr: st.dpr, postfx: st.postfx, flags: st.postfxState?.flags ?? null },
    dataset: { quality: app.dataset.quality, vfit: app.dataset.vfit, phase: app.dataset.phase, theme: app.dataset.theme ?? null, mode: app.dataset.mode ?? null, level: app.dataset.level ?? null, result: app.dataset.result ?? null },
    errors: [...H.errors],
  };
})()`;

async function main() {
  if (!noBuild) {
    console.log('[escape-room-shots] vite build apps/escape-room …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/escape-room/dist');
  mkdirSync(outDir, { recursive: true });

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-esc-shots-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  try {
    const page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    let browser = null;
    try {
      browser = (await conn.send('Browser.getVersion')).product;
    } catch {
      /* ignore */
    }
    await page.navigate(`${url}?capture=1&governor=0`);
    await page.waitFor("window.__escape && window.__escape.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    await sleep(900);
    await page.evaluate("document.getElementById('g3d-af')?.remove(); document.querySelectorAll('.er-toast').forEach((e) => e.remove());");

    const results = [];
    const capture = async (def, name, extra = {}) => {
      await page.evaluate("window.dispatchEvent(new Event('resize'))");
      await sleep(160);
      await page.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))', { awaitPromise: true });
      const info = await page.evalJson(INFO_EXPR);
      const pixels = await page.evalJson(SAMPLE_STATS);
      const file = join(outDir, name);
      await page.screenshot(file);
      const rec = { file: name, label: def.label, viewport: `${def.w}×${def.h} @${def.dpr}`, quality: info.stats.quality, info, pixels, bytes: statSync(file).size, ...extra };
      results.push(rec);
      console.log(`[escape-room-shots] ${name} ${def.w}×${def.h} mean=${pixels?.mean} sat=${pixels?.saturation} blown=${pixels?.blownPct}% calls=${info.stats.calls} tris=${info.stats.triangles} err=${info.errors.length}`);
    };
    const portrait = { w: 390, h: 844, dpr: 2 };
    const fromMenu = async (theme, mode, opts = {}) => {
      await page.evaluate('window.__escape.toMenu()');
      await sleep(220);
      if (theme) await page.evaluate(`window.__escape.setTheme(${JSON.stringify(theme)})`);
      await sleep(360);
      await page.evaluate(`window.__escape.start(${JSON.stringify(mode)}, ${JSON.stringify(opts)})`);
      await sleep(mode === 'timed' || mode === 'daily' ? 420 : 620);
    };

    // 主菜单
    await capture({ ...portrait, label: '主菜单 · 烛影书房背景' }, '01-390x844-ultra-menu.png');
    // 章节选择弹层
    await page.evaluate("document.querySelector('[data-act=\"menu-story\"]')?.click()");
    await sleep(320);
    await capture({ ...portrait, label: '章节选择 · 12 章三主题' }, '12-390x844-ultra-levels.png');
    await page.evaluate("document.querySelector('[data-act=\"levels-close\"]')?.click()");
    await sleep(200);
    // 设置 / 玩法
    await page.evaluate("document.querySelector('[data-act=\"menu-settings\"]')?.click()");
    await sleep(320);
    await capture({ ...portrait, label: '设置弹层' }, '07-390x844-ultra-settings.png');
    await page.evaluate("document.querySelector('[data-act=\"settings-close\"]')?.click()");
    await sleep(160);
    await page.evaluate("document.querySelector('[data-act=\"menu-howto\"]')?.click()");
    await sleep(320);
    await capture({ ...portrait, label: '玩法说明' }, '08-390x844-ultra-howto.png');
    await page.evaluate("document.querySelector('[data-act=\"howto-close\"]')?.click()");
    await sleep(200);

    // 三主题游玩
    await fromMenu('study', 'story', { levelId: 'study-1' });
    await capture({ ...portrait, label: '烛影书房 · 第 1 章' }, '390x844-ultra.png');
    await capture({ ...portrait, label: '烛影书房 · 第 1 章（母题图）' }, '02-390x844-ultra-study.png');

    // 线索弹卡（clock 在屏内，真实点选）
    const clock = await page.evalJson('window.__escape.projectHotspot("clock")');
    if (clock?.visible) await page.evaluate(`window.__escape.tapAt(${clock.x}, ${clock.y})`);
    await sleep(360);
    await capture({ ...portrait, label: '线索调查弹卡' }, '04-390x844-ultra-clue.png');
    await page.evaluate("document.querySelector('[data-act=\"inspect-close\"]')?.click()");
    await sleep(180);

    // 实验室
    await fromMenu('lab', 'story', { levelId: 'lab-1' });
    await capture({ ...portrait, label: '量子实验室 · 第 1 章' }, '03-390x844-ultra-lab.png');

    // 船舱
    await fromMenu('cabin', 'story', { levelId: 'cabin-1' });
    await capture({ ...portrait, label: '幽灵船舱 · 第 1 章' }, '05-390x844-ultra-cabin.png');

    // 密码盘（书房保险箱：先补齐线索再打开）
    await fromMenu('study', 'story', { levelId: 'study-1' });
    for (const id of ['note', 'clock', 'painting', 'bookshelf', 'drawer']) {
      await page.evaluate(`window.__escape.interact(${JSON.stringify(id)})`);
      await sleep(90);
      if (await page.evaluate("!!document.querySelector('.er-sheet-inspect')")) {
        await page.evaluate("document.querySelector('[data-act=\"inspect-close\"]')?.click()");
        await sleep(90);
      }
    }
    const studyLvl = await page.evalJson('window.__escape.getLevel("study-1")');
    for (const id of studyLvl.switchOrder) {
      await page.evaluate(`window.__escape.interact(${JSON.stringify(id)})`);
      await sleep(70);
    }
    await page.evaluate('window.__escape.interact("safe")');
    await sleep(360);
    for (let i = 0; i < 3; i += 1) {
      for (let k = 0; k < Number(studyLvl.code[i]); k += 1) {
        await page.evaluate(`document.querySelectorAll('.er-dial-step[data-act="dial-inc"]')[${i}]?.click()`);
        await sleep(30);
      }
    }
    await page.evaluate("document.querySelectorAll('.er-toast').forEach((e) => e.remove())");
    await sleep(260);
    await capture({ ...portrait, label: '保险箱三位密码盘' }, '06-390x844-ultra-dial.png');
    await page.evaluate("document.querySelector('[data-act=\"dial-close\"]')?.click()");
    await sleep(160);

    // 结算（使用真实 autoSolve 走完整通关流程，等待结算弹层）
    await fromMenu('lab', 'story', { levelId: 'lab-1' });
    await page.evaluate('window.__escape.autoSolve(true)');
    await page.waitFor("!!document.querySelector('.er-sheet-result')", 6000, 'result sheet');
    await sleep(450);
    await capture({ ...portrait, label: '通关结算弹层' }, '09-390x844-ultra-result.png');

    // 横屏 844×390
    await page.evaluate('window.__escape.toMenu()');
    await page.setMetrics(844, 390, 2, true);
    await sleep(500);
    await page.evaluate('window.__escape.setTheme("cabin")');
    await sleep(380);
    await page.evaluate('window.__escape.start("story", { levelId: "cabin-1" })');
    await sleep(700);
    await capture({ w: 844, h: 390, dpr: 2, label: '横屏 · 幽灵船舱第 1 章' }, '10-844x390-ultra-landscape-cabin.png');

    // 平板 820×1180
    await page.evaluate('window.__escape.toMenu()');
    await page.setMetrics(820, 1180, 2, true);
    await sleep(500);
    await page.evaluate('window.__escape.setTheme("lab")');
    await sleep(380);
    await page.evaluate('window.__escape.start("story", { levelId: "lab-1" })');
    await sleep(750);
    await capture({ w: 820, h: 1180, dpr: 2, label: '平板 · 量子实验室第 1 章' }, '11-820x1180-ultra-tablet-lab.png');

    // high 档 390×844 书房
    await page.evaluate('window.__escape.toMenu()');
    await page.setMetrics(390, 844, 2, true);
    await sleep(450);
    await page.evaluate("window.__escape.setQuality('high')");
    await sleep(320);
    await page.evaluate('window.__escape.setTheme("study")');
    await sleep(360);
    await page.evaluate('window.__escape.start("story", { levelId: "study-1" })');
    await sleep(700);
    await capture({ ...portrait, label: 'high 档 · 烛影书房第 1 章' }, '13-390x844-high-study.png');

    const passed = results.filter((r) => r.info.errors.length === 0 && r.info.dataset.vfit === 'ok' && r.pixels && r.pixels.mean > 18 && r.pixels.mean < 235 && r.pixels.blownPct < 14).length;
    const metrics = {
      suite: 'escape-room-shots',
      generatedAt: new Date().toISOString(),
      appVersion,
      browser,
      shots: results.length,
      passed,
      checks: {
        zeroErrors: results.every((r) => r.info.errors.length === 0),
        vfitOk: results.every((r) => r.info.dataset.vfit === 'ok'),
        exposureInRange: results.every((r) => r.pixels && r.pixels.mean > 18 && r.pixels.mean < 235 && r.pixels.blownPct < 14),
        qualityLabels: [...new Set(results.map((r) => r.quality))],
        maxCalls: Math.max(...results.map((r) => r.info.stats.calls)),
        maxTriangles: Math.max(...results.map((r) => r.info.stats.triangles)),
      },
      results,
    };
    writeFileSync(join(outDir, 'metrics.json'), `${JSON.stringify(metrics, null, 2)}\n`, 'utf8');
    console.log(`[escape-room-shots] shots=${results.length} passed=${passed} maxCalls=${metrics.checks.maxCalls} maxTris=${metrics.checks.maxTriangles} zeroErrors=${metrics.checks.zeroErrors} vfitOk=${metrics.checks.vfitOk} exposureInRange=${metrics.checks.exposureInRange}`);
    if (passed !== results.length || !metrics.checks.zeroErrors || !metrics.checks.vfitOk) process.exitCode = 1;
  } finally {
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[escape-room-shots] FATAL', error?.stack ?? error);
  process.exit(2);
});