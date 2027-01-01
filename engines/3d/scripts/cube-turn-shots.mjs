#!/usr/bin/env node
// 0.15.0 旗舰 09 cube-turn（方块转面 / Cube Turn 3D）截图矩阵（npm run shots:cube-turn [--no-build]）
// 真实运行画面：主菜单 + 鎏金限时主图 / 胡桃木步数 / 冰晶每日 / 结算 / 设置 / 横屏主菜单 / 横屏游玩
// 产出 docs/shots/cube-turn/*.png ×9（其中 390x844-ultra.png 为登记表主图）+ metrics.json

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const appDir = join(root, 'apps', 'cube-turn');
const distDir = join(appDir, 'dist');
const outDir = join(root, 'docs', 'shots', 'cube-turn');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();
if (!noBuild) await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 dist');
mkdirSync(outDir, { recursive: true });

const { server, url } = await startStaticServer(distDir);
const profile = createProfile('g3d-cube-turn-shots-');
const edge = launchEdge(findEdge(), profile);
const conn = new Cdp(await edge.wsUrl);
await conn.open();
const shots = [];
const metrics = {};
let page;
let serverRef = server;
const READY = "window.__cubeTurn && window.__cubeTurn.ready === true && document.getElementById('app')?.dataset.ready === '1'";

async function boot(conn, width, height, label) {
  const pg = await openPage(conn, { width, height, dpr: 2 });
  await pg.navigate(`${url}?capture=1&governor=0`);
  await pg.waitFor(READY, 120000, `boot ${label}`);
  // 截图专用：像用户一样点掉 AppFeel「安装到主屏」横幅的 ✕
  await pg.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
  await pg.evaluate("window.__cubeTurn.setOptions({ quality: 'ultra', lang: 'zh', theme: 'gold' })");
  await sleep(1200);
  return pg;
}

try {
  page = await boot(conn, 390, 844, 'portrait');
  const snap = async (name, waitMs = 0) => {
    if (waitMs) await sleep(waitMs);
    const file = join(outDir, name);
    await page.screenshot(file);
    const info = await page.evalJson("(() => { const H = window.__cubeTurn; const i = H.info(); const st = H.getState(); return { phase: document.getElementById('app').dataset.phase, mode: st?.mode ?? 'menu', theme: i.theme, quality: i.quality, calls: i.calls, triangles: i.triangles, vfit: document.getElementById('app').dataset.vfit, vframe: document.getElementById('app').dataset.vframe, moves: st?.moves ?? 0, faces: st?.faces ?? 0, score: st?.score ?? 0, errors: [...H.errors] }; })()");
    shots.push(name);
    metrics[name] = info;
    console.log(`[cube-turn-shots] ✓ ${name} calls=${info.calls} tris=${info.triangles} vfit=${info.vfit} phase=${info.phase} theme=${info.theme} errors=${info.errors.length}`);
  };
  await snap('00-390x844-ultra-menu.png');

  // 鎏金 · 限时复原主图：完成打乱后真实转 3 步（形成进度与得分）
  await page.evaluate("window.__cubeTurn.start('timed', { skipCountdown: true, seed: 20261228 }); window.__cubeTurn.finishScramble();");
  await sleep(500);
  // 沿提示解走若干步直到至少复原 1 个面（进度条与得分可见），再停下来截图
  const mainState = await page.evalJson(`(() => { const H = window.__cubeTurn; for (let n = 0; n < 16; n += 1) { const st = H.getState(); if (!st || st.phase !== 'playing') break; if (st.faces >= 1) break; const mv = H.hint(); if (!mv) break; H.turnMove(mv); H.finishAnimations(); } H.finishAnimations(); return H.getState(); })()`);
  if (!mainState || mainState.phase !== 'playing') {
    await page.evaluate("window.__cubeTurn.start('timed', { skipCountdown: true, seed: 20261228 }); window.__cubeTurn.finishScramble();");
    await sleep(300);
    await page.evaluate("window.__cubeTurn.turn('F', false); window.__cubeTurn.finishAnimations();");
  }
  await sleep(450);
  await snap('390x844-ultra.png', 500);

  // 胡桃木 · 步数挑战
  await page.evaluate("window.__cubeTurn.setOptions({ theme: 'wood' }); window.__cubeTurn.start('moves', { skipCountdown: true, seed: 20261229, theme: 'wood' }); window.__cubeTurn.finishScramble();");
  await sleep(500);
  await page.evaluate("window.__cubeTurn.turn('L', false); window.__cubeTurn.finishAnimations(); window.__cubeTurn.turn('D', true); window.__cubeTurn.finishAnimations();");
  await snap('01-390x844-ultra-wood-moves.png', 900);

  // 冰晶 · 每日打乱（同一天同一题面）
  await page.evaluate("window.__cubeTurn.setOptions({ theme: 'crystal' }); window.__cubeTurn.start('daily', { skipCountdown: true, theme: 'crystal' }); window.__cubeTurn.finishScramble();");
  await sleep(500);
  await page.evaluate("window.__cubeTurn.turn('U', true); window.__cubeTurn.finishAnimations(); window.__cubeTurn.turn('F', false); window.__cubeTurn.finishAnimations();");
  await snap('02-390x844-ultra-crystal-daily.png', 900);

  // 结算：真实完成一局（3 星评价 + 彩纸庆祝）
  await page.evaluate("window.__cubeTurn.setOptions({ theme: 'gold' }); window.__cubeTurn.start('timed', { skipCountdown: true, seed: 77 }); window.__cubeTurn.finishScramble();");
  await sleep(450);
  await page.evaluate("window.__cubeTurn.forceFinish('solved')");
  await sleep(850);
  await snap('03-390x844-ultra-result.png');

  // 设置面板（画质 / 语言 / 触感 / 音量）
  await page.evaluate("window.__cubeTurn.menu()");
  await sleep(500);
  await page.evaluate("window.__cubeTurn.openSheet('settings')");
  await sleep(650);
  await snap('04-390x844-ultra-settings.png');
  await page.evaluate('window.__cubeTurn.closeSheet()');

  // 胡桃木主菜单（三主题切换后的菜单画面）
  await page.evaluate("window.__cubeTurn.setOptions({ theme: 'wood' })");
  await sleep(900);
  await snap('05-390x844-ultra-menu-wood.png');
  await page.evaluate("window.__cubeTurn.setOptions({ theme: 'gold' })");
  await sleep(500);

  // 横屏：主菜单 + 游玩（844×390 手机横屏）
  page = await boot(conn, 844, 390, 'landscape');
  await snap('06-844x390-ultra-landscape-menu.png', 700);
  await page.evaluate("window.__cubeTurn.start('timed', { skipCountdown: true, seed: 20261228 }); window.__cubeTurn.finishScramble();");
  await sleep(450);
  await page.evaluate("window.__cubeTurn.turn('F', false); window.__cubeTurn.finishAnimations(); window.__cubeTurn.turn('U', true); window.__cubeTurn.finishAnimations();");
  await snap('07-844x390-ultra-landscape-play.png', 900);

  const report = { generatedAt: new Date().toISOString(), suite: 'cube-turn-shots', version: appVersion, stamp, shots, metrics };
  writeFileSync(join(outDir, 'metrics.json'), JSON.stringify(report, null, 2));
  console.log(`[cube-turn-shots] OK ${shots.length} shots → docs/shots/cube-turn/`);
} finally {
  await cleanup(conn, edge, serverRef, profile).catch(() => {});
  await new Promise((r) => server.close(r));
}