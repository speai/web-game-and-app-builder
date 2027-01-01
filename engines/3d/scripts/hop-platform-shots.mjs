#!/usr/bin/env node
// 0.11.0 旗舰 05 hop-platform（高空跳台）截图矩阵（npm run shots:hop-platform [--no-build]）
// 真实运行画面：主菜单 + 花园 1-1 开局 / 花园 1-4 花冠之巅 / 云海 2-1 / 星夜 3-1 / 横屏花园 1-1
// 产出 docs/shots/hop-platform/*.png ×6（其中 390x844-ultra.png 为登记表主图）+ metrics.json

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const appDir = join(root, 'apps', 'hop-platform');
const distDir = join(appDir, 'dist');
const outDir = join(root, 'docs', 'shots', 'hop-platform');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();
if (!noBuild) await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 dist');
mkdirSync(outDir, { recursive: true });

const { server, url } = await startStaticServer(distDir);
const profile = createProfile('g3d-hop-platform-shots-');
const edge = launchEdge(findEdge(), profile);
const conn = new Cdp(await edge.wsUrl);
await conn.open();
const shots = [];
const metrics = {};
let page;
try {
  page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
  await page.navigate(`${url}?capture=1&governor=0`);
  await page.waitFor("window.__hopPlatform && window.__hopPlatform.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot');
  // 截图专用：像用户一样点掉 AppFeel「安装到主屏」横幅的 ✕（install pill 每次启动都会重新出现，不读持久化关闭标记）
  await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
  await page.evaluate("window.__hopPlatform.setQuality('ultra')");
  await sleep(1600);
  const snap = async (name, waitMs = 0) => {
    if (waitMs) await sleep(waitMs);
    const file = join(outDir, name);
    await page.screenshot(file);
    const info = await page.evalJson("(() => { const H = window.__hopPlatform; const i = H.renderInfo(); return { phase: document.getElementById('app').dataset.phase, quality: i.quality, calls: i.stats.calls, triangles: i.stats.triangles, frameOk: i.frame.ok, scene: i.scene }; })()");
    shots.push(name);
    metrics[name] = info;
    console.log(`[hop-shots] ✓ ${name} calls=${info.calls} tris=${info.triangles} frameOk=${info.frameOk}`);
  };
  await snap('00-390x844-ultra-menu.png');

  const play = async (mode, opts, waitMs) => {
    await page.evaluate(`window.__hopPlatform.start(${JSON.stringify(mode)}, ${JSON.stringify({ ...opts, skipCountdown: true })})`);
    await page.evaluate('window.__hopPlatform.autoInput(true)');
    await sleep(waitMs);
  };

  await play('level', { level: 0, seed: 7 }, 1500);
  await snap('390x844-ultra.png');
  await snap('01-390x844-ultra-garden-1-1.png');

  await play('level', { level: 3, seed: 7 }, 1700);
  await snap('02-390x844-ultra-garden-1-4.png');

  await play('level', { level: 4, seed: 7 }, 1900);
  await snap('03-390x844-ultra-cloud-2-1.png');

  await play('level', { level: 8, seed: 7 }, 1900);
  await snap('04-390x844-ultra-night-3-1.png');

  page = await openPage(conn, { width: 844, height: 390, dpr: 2 });
  await page.navigate(`${url}?capture=1&governor=0`);
  await page.waitFor("window.__hopPlatform && window.__hopPlatform.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot landscape');
  await page.evaluate("window.__hopPlatform.setQuality('ultra')");
  await sleep(1500);
  await play('level', { level: 0, seed: 7 }, 1700);
  await snap('05-844x390-ultra-garden-1-1.png');

  const report = { generatedAt: new Date().toISOString(), suite: 'hop-platform-shots', version: appVersion, stamp, shots, metrics };
  writeFileSync(join(outDir, 'metrics.json'), JSON.stringify(report, null, 2));
  console.log(`[hop-shots] OK ${shots.length} shots → docs/shots/hop-platform/`);
} finally {
  await cleanup(conn, edge, profile);
  await new Promise((r) => server.close(r));
}