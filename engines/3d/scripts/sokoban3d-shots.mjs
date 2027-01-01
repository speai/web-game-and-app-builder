#!/usr/bin/env node
// 0.12.0 旗舰 07 sokoban3d（立体推箱 / Box Push 3D）截图矩阵（npm run shots:sokoban3d [--no-build]）
// 真实运行画面：主菜单 + 炉火木屋 1-1 / 苔石庭院 2-1 / 极光冰屋 3-1 / 每日一关 / 横屏炉火木屋
// 产出 docs/shots/sokoban3d/*.png ×6（其中 390x844-ultra.png 为登记表主图）+ metrics.json

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const appDir = join(root, 'apps', 'sokoban3d');
const distDir = join(appDir, 'dist');
const outDir = join(root, 'docs', 'shots', 'sokoban3d');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();
if (!noBuild) await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 dist');
mkdirSync(outDir, { recursive: true });

const { server, url } = await startStaticServer(distDir);
const profile = createProfile('g3d-sokoban-shots-');
const edge = launchEdge(findEdge(), profile);
const conn = new Cdp(await edge.wsUrl);
await conn.open();
const shots = [];
const metrics = {};
let page;
const READY = "window.__sokoban && window.__sokoban.ready === true && document.getElementById('app')?.dataset.ready === '1'";

async function boot(conn, width, height, label) {
  const pg = await openPage(conn, { width, height, dpr: 2 });
  await pg.navigate(`${url}?capture=1&governor=0`);
  await pg.waitFor(READY, 120000, `boot ${label}`);
  // 截图专用：像用户一样点掉 AppFeel「安装到主屏」横幅的 ✕（install pill 每次启动都会重新出现，不读持久化关闭标记）
  await pg.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
  await pg.evaluate("window.__sokoban.setQuality('ultra')");
  await sleep(1400);
  return pg;
}

try {
  page = await boot(conn, 390, 844, 'portrait');
  const snap = async (name, waitMs = 0) => {
    if (waitMs) await sleep(waitMs);
    const file = join(outDir, name);
    await page.screenshot(file);
    const info = await page.evalJson("(() => { const H = window.__sokoban; const i = H.renderInfo(); const st = H.getState(); return { phase: document.getElementById('app').dataset.phase, score: st?.score ?? 0, moves: st?.moves ?? 0, quality: i.quality, calls: i.stats.calls, triangles: i.stats.triangles, vfit: document.getElementById('app').dataset.vfit, scene: i.scene, errors: [...H.errors] }; })()");
    shots.push(name);
    metrics[name] = info;
    console.log(`[sokoban-shots] ✓ ${name} calls=${info.calls} tris=${info.triangles} vfit=${info.vfit} phase=${info.phase} errors=${info.errors.length}`);
  };
  await snap('00-390x844-ultra-menu.png');

  // 按提示走一步（停在游玩中：HUD 步数 1/标准、主角与木箱已动），作为登记表主图
  const hintStep = async () => {
    await page.evaluate("(() => { const H = window.__sokoban; const st = H.getState(); if (window.__sokoban.isReducedMotion?.()) return; const h = H.hint(); if (h) H.step(h.dir); })()");
    await sleep(820);
  };

  await page.evaluate("window.__sokoban.start('level', { level: 0, skipCountdown: true })");
  await sleep(640);
  await hintStep();
  await snap('390x844-ultra.png');
  await snap('01-390x844-ultra-cabin-1-1.png');

  await page.evaluate("window.__sokoban.start('level', { level: 8, skipCountdown: true })");
  await sleep(640);
  await hintStep();
  await snap('02-390x844-ultra-garden-2-1.png');

  await page.evaluate("window.__sokoban.start('level', { level: 16, skipCountdown: true })");
  await sleep(640);
  await hintStep();
  await snap('03-390x844-ultra-igloo-3-1.png');

  await page.evaluate("window.__sokoban.start('daily', { skipCountdown: true })");
  await sleep(640);
  await hintStep();
  await snap('04-390x844-ultra-daily.png');

  page = await boot(conn, 844, 390, 'landscape');
  await page.evaluate("window.__sokoban.start('level', { level: 0, skipCountdown: true })");
  await sleep(640);
  await hintStep();
  await snap('05-844x390-ultra-cabin-1-1.png');

  const report = { generatedAt: new Date().toISOString(), suite: 'sokoban3d-shots', version: appVersion, stamp, shots, metrics };
  writeFileSync(join(outDir, 'metrics.json'), JSON.stringify(report, null, 2));
  console.log(`[sokoban-shots] OK ${shots.length} shots → docs/shots/sokoban3d/`);
} finally {
  await cleanup(conn, edge, profile);
  await new Promise((r) => server.close(r));
}