#!/usr/bin/env node
// 0.13.0 旗舰 08 diorama（小岛沙盘 / Tiny Isle 3D）截图矩阵（npm run shots:diorama [--no-build]）
// 真实运行画面：主菜单 + 晴昼主图 / 暮雨 / 星夜 / 雪午 / 每日主题 / 拍照明信片 / 横屏主图
// 产出 docs/shots/diorama/*.png ×8（其中 390x844-ultra.png 为登记表主图）+ metrics.json

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const appDir = join(root, 'apps', 'diorama');
const distDir = join(appDir, 'dist');
const outDir = join(root, 'docs', 'shots', 'diorama');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();
if (!noBuild) await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 dist');
mkdirSync(outDir, { recursive: true });

const { server, url } = await startStaticServer(distDir);
const profile = createProfile('g3d-diorama-shots-');
const edge = launchEdge(findEdge(), profile);
const conn = new Cdp(await edge.wsUrl);
await conn.open();
const shots = [];
const metrics = {};
let page;
let serverRef = server;
const READY = "window.__diorama && window.__diorama.ready === true && document.getElementById('app')?.dataset.ready === '1'";

async function boot(conn, width, height, label) {
  const pg = await openPage(conn, { width, height, dpr: 2 });
  await pg.navigate(`${url}?capture=1&governor=0`);
  await pg.waitFor(READY, 120000, `boot ${label}`);
  // 截图专用：像用户一样点掉 AppFeel「安装到主屏」横幅的 ✕
  await pg.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
  await pg.evaluate("window.__diorama.setQuality('ultra')");
  await sleep(1400);
  return pg;
}

try {
  page = await boot(conn, 390, 844, 'portrait');
  const snap = async (name, waitMs = 0) => {
    if (waitMs) await sleep(waitMs);
    const file = join(outDir, name);
    await page.screenshot(file);
    const info = await page.evalJson("(() => { const H = window.__diorama; const i = H.renderInfo(); const st = H.getState(); const sc = i.scene || {}; return { phase: document.getElementById('app').dataset.phase, mode: st?.mode ?? 'menu', score: st?.score ?? 0, items: st?.itemCount ?? 0, quality: i.quality, calls: i.stats.calls, triangles: i.stats.triangles, vfit: document.getElementById('app').dataset.vfit, weather: sc.weather ?? st?.weather ?? null, timeOfDay: sc.timeOfDay ?? st?.timeOfDay ?? null, night: sc.night ?? null, lightsOn: sc.lightsOn ?? null, errors: [...H.errors] }; })()");
    shots.push(name);
    metrics[name] = info;
    console.log(`[diorama-shots] ✓ ${name} calls=${info.calls} tris=${info.triangles} vfit=${info.vfit} phase=${info.phase} errors=${info.errors.length}`);
  };
  await snap('00-390x844-ultra-menu.png');

  // 晴昼正午主图：14 件摆件、自动时间关闭
  await page.evaluate("window.__diorama.startFree({ seed: 20261028, size: 9, timeOfDay: 10, weather: 'clear' }); window.__diorama.setAutoCycle(false); window.__diorama.autoPlaceAll(14);");
  await snap('390x844-ultra.png', 1500);

  // 暮色细雨：暖窗灯 + 雨丝 + 倒影
  await page.evaluate("window.__diorama.setWeather('rain'); window.__diorama.setTimeOfDay(18.6);");
  await snap('01-390x844-ultra-dusk-rain.png', 1400);

  // 星夜：月光石蓝 + 暖窗灯与星点
  await page.evaluate("window.__diorama.setWeather('clear'); window.__diorama.setTimeOfDay(21.5);");
  await snap('02-390x844-ultra-night.png', 1400);

  // 落雪正午：雪花粒子 + 冷调天光
  await page.evaluate("window.__diorama.setWeather('snow'); window.__diorama.setTimeOfDay(12);");
  await snap('03-390x844-ultra-snow-noon.png', 1400);

  // 每日主题：风车牧场 4 目标全部达成（结算飘字 + 主题目标勾选）
  await page.evaluate("window.__diorama.setWeather('clear'); window.__diorama.startDaily(); window.__diorama.setAutoCycle(false); window.__diorama.autoPlaceAll(20);");
  await snap('04-390x844-ultra-daily.png', 1300);

  // 拍照模式：真实点相机键 → 快门 → 明信片卡片（含边框 / 水印 / 日期）
  await page.evaluate("window.__diorama.startFree({ seed: 20261028, size: 9, timeOfDay: 16.8, weather: 'clear' }); window.__diorama.setAutoCycle(false); window.__diorama.autoPlaceAll(16);");
  await sleep(1200);
  await page.evaluate("document.querySelector('.dio-hud [data-action=photo]').click()");
  await sleep(700);
  await snap('05-390x844-ultra-photo-frame.png');
  await page.evaluate("document.querySelector('.dio-photo [data-paction=shoot]').click()");
  await sleep(1500);
  await snap('05-390x844-ultra-photo-card.png');

  // 横屏主图：844×390 手机横屏
  page = await boot(conn, 844, 390, 'landscape');
  await page.evaluate("window.__diorama.startFree({ seed: 20261028, size: 9, timeOfDay: 10, weather: 'clear' }); window.__diorama.setAutoCycle(false); window.__diorama.autoPlaceAll(12);");
  await snap('06-844x390-ultra-landscape.png', 1500);

  const report = { generatedAt: new Date().toISOString(), suite: 'diorama-shots', version: appVersion, stamp, shots, metrics };
  writeFileSync(join(outDir, 'metrics.json'), JSON.stringify(report, null, 2));
  console.log(`[diorama-shots] OK ${shots.length} shots → docs/shots/diorama/`);
} finally {
  await cleanup(conn, edge, serverRef, profile).catch(() => {});
  await new Promise((r) => server.close(r));
}