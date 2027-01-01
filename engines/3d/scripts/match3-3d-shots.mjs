#!/usr/bin/env node
// 0.11.0 旗舰 06 match3-3d（宝石三消 / Gem Match 3D）截图矩阵（npm run shots:match3-3d [--no-build]）
// 真实运行画面：主菜单 + 糖果庭院 1-1 / 冰霜工坊 2-1 / 星夜甜品台 3-1 / 限时挑战 / 横屏糖果庭院
// 产出 docs/shots/match3-3d/*.png ×6（其中 390x844-ultra.png 为登记表主图）+ metrics.json

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const appDir = join(root, 'apps', 'match3-3d');
const distDir = join(appDir, 'dist');
const outDir = join(root, 'docs', 'shots', 'match3-3d');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();
if (!noBuild) await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 dist');
mkdirSync(outDir, { recursive: true });

const { server, url } = await startStaticServer(distDir);
const profile = createProfile('g3d-match3-shots-');
const edge = launchEdge(findEdge(), profile);
const conn = new Cdp(await edge.wsUrl);
await conn.open();
const shots = [];
const metrics = {};
let page;
const READY = "window.__match3 && window.__match3.ready === true && document.getElementById('app')?.dataset.ready === '1'";

async function boot(conn, width, height, label) {
  const pg = await openPage(conn, { width, height, dpr: 2 });
  await pg.navigate(`${url}?capture=1&governor=0`);
  await pg.waitFor(READY, 120000, `boot ${label}`);
  // 截图专用：像用户一样点掉 AppFeel「安装到主屏」横幅的 ✕（install pill 每次启动都会重新出现，不读持久化关闭标记）
  await pg.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
  await pg.evaluate("window.__match3.setQuality('ultra')");
  await sleep(1400);
  return pg;
}

try {
  page = await boot(conn, 390, 844, 'portrait');
  const snap = async (name, waitMs = 0) => {
    if (waitMs) await sleep(waitMs);
    const file = join(outDir, name);
    await page.screenshot(file);
    const info = await page.evalJson("(() => { const H = window.__match3; const i = H.renderInfo(); return { phase: document.getElementById('app').dataset.phase, score: window.__match3.getState()?.score ?? 0, quality: i.quality, calls: i.stats.calls, triangles: i.stats.triangles, vfit: document.getElementById('app').dataset.vfit, scene: i.scene, errors: [...H.errors] }; })()");
    shots.push(name);
    metrics[name] = info;
    console.log(`[match3-shots] ✓ ${name} calls=${info.calls} tris=${info.triangles} vfit=${info.vfit} errors=${info.errors.length}`);
  };
  await snap('00-390x844-ultra-menu.png');

  // 先托管自动走 1~2 步（让棋盘有分数、HUD 有进度），随即关闭托管停在游玩中画面
  const play = async (mode, opts, waitMs = 220) => {
    await page.evaluate(`window.__match3.start(${JSON.stringify(mode)}, ${JSON.stringify({ ...opts, skipCountdown: true })})`);
    await sleep(540);
    await page.evaluate('window.__match3.autoInput(true)');
    await sleep(430);
    await page.evaluate('window.__match3.autoInput(false)');
    await sleep(waitMs);
  };

  // 关卡 1-1：按提示走一步正常消除（约 200~400 分，停在游玩中），不托管以免直接通关
  await page.evaluate("window.__match3.start('level', { level: 0, skipCountdown: true, seed: 7 })");
  await sleep(620);
  await page.evaluate("(() => { const H = window.__match3; const h = H.hint(); if (h) H.trySwap(h.a.row, h.a.col, h.b.row, h.b.col); })()");
  await sleep(820);
  await snap('390x844-ultra.png');
  await snap('01-390x844-ultra-candy-1-1.png');

  await play('level', { level: 8, seed: 7 });
  await snap('02-390x844-ultra-ice-2-1.png');

  await play('level', { level: 16, seed: 7 });
  await snap('03-390x844-ultra-night-3-1.png');

  await play('timed', { seed: 7 }, 320);
  await snap('04-390x844-ultra-timed.png');
  await page.evaluate('window.__match3.autoInput(false)');

  page = await boot(conn, 844, 390, 'landscape');
  await page.evaluate("window.__match3.start('level', { level: 0, skipCountdown: true, seed: 7 })");
  await sleep(620);
  await page.evaluate("(() => { const H = window.__match3; const h = H.hint(); if (h) H.trySwap(h.a.row, h.a.col, h.b.row, h.b.col); })()");
  await sleep(820);
  await snap('05-844x390-ultra-candy-1-1.png');

  const report = { generatedAt: new Date().toISOString(), suite: 'match3-3d-shots', version: appVersion, stamp, shots, metrics };
  writeFileSync(join(outDir, 'metrics.json'), JSON.stringify(report, null, 2));
  console.log(`[match3-shots] OK ${shots.length} shots → docs/shots/match3-3d/`);
} finally {
  await cleanup(conn, edge, profile);
  await new Promise((r) => server.close(r));
}