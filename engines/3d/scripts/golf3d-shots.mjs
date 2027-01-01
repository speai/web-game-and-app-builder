#!/usr/bin/env node
// 0.22.0 旗舰 14 golf3d（迷你高尔夫 / Mini Golf 3D）截图矩阵（npm run shots:golf3d）
// 产出：docs/shots/golf3d/*.png（其中 390x844-ultra.png 为旗舰登记表主图）+ metrics.json。
// 用法：node scripts/golf3d-shots.mjs [--no-build]

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const appDir = join(root, 'apps', 'golf3d');
const distDir = join(appDir, 'dist');
const outDir = join(root, 'docs', 'shots', 'golf3d');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const INFO_EXPR = `(() => {
  const H = window.__golf3d; const app = document.getElementById('app');
  const s = H.getState(); const st = H.stageStats(); const si = H.sceneInfo();
  return { phase: app.dataset.phase, mode: app.dataset.mode, theme: app.dataset.theme, hole: s.holeNumber, holes: s.holesTotal, holeId: s.holeId, par: s.par, strokes: s.strokes, score: s.score, shotCount: s.shotsFired, phaseKernel: s.phase, quality: app.dataset.quality, vfit: app.dataset.vfit, scene: { world: si.world, theme: si.theme, merged: si.mergedStatic, bound: si.texturesBound, holeObjects: si.holeObjects, fitDistance: Math.round(si.fitDistance * 100) / 100, fitOk: si.fitOk, guide: si.guideVisible, yaw: Math.round(si.cameraYaw * 100) / 100 }, stats: { calls: st.calls, triangles: st.triangles, textures: st.textures, geometries: st.geometries, postfx: st.postfx }, errors: H.errors.length };
})()`;

async function main() {
  if (!noBuild) {
    console.log('[golf3d-shots] vite build apps/golf3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/golf3d/dist');
  mkdirSync(outDir, { recursive: true });

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-golf-shots-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?capture=1&governor=0&nosw=1`);
    await page.waitFor("window.__golf3d && window.__golf3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    await sleep(1600);
    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(200);

    const results = [];
    const capture = async (name, label, extra = {}) => {
      const file = join(outDir, name);
      await page.screenshot(file);
      const info = await page.evalJson(INFO_EXPR);
      const bytes = statSync(file).size;
      results.push({ file: name, label, viewport: `${extra.w ?? 390}×${extra.h ?? 844} @2`, info, bytes, ...extra.extra });
      console.log(`[golf3d-shots] ${name} ${info.phase}/${info.mode}/${info.theme} calls=${info.stats.calls} tris=${info.stats.triangles} vfit=${info.vfit} ${Math.round(bytes / 1024)}KB`);
    };
    const waitAiming = async (ms = 12000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        const p = await page.evaluate('window.__golf3d.getState().phase');
        if (p === 'aiming' || p === 'holed' || p === 'ended') return p;
        await sleep(140);
      }
      return 'timeout';
    };

    // 1) 菜单三世界
    await capture('01-menu-garden.png', '主菜单 · 花园世界预览');
    await page.evaluate("window.__golf3d.setWorld('island')");
    await sleep(1200);
    await capture('02-menu-island.png', '主菜单 · 海岛世界预览');
    await page.evaluate("window.__golf3d.setWorld('space')");
    await sleep(1200);
    await capture('03-menu-space.png', '主菜单 · 太空世界预览');
    await page.evaluate("window.__golf3d.setWorld('garden')");
    await sleep(900);

    // 2) 玩法 / 设置
    await page.evaluate("document.querySelector('.golf-menu-links [data-act=\"howto\"]')?.click()");
    await sleep(360);
    await capture('04-howto.png', '玩法说明弹层');
    await page.evaluate("document.querySelector('.golf-modal [data-act=\"modal-close\"]')?.click()");
    await sleep(240);
    await page.evaluate("document.querySelector('.golf-menu-links [data-act=\"settings\"]')?.click()");
    await sleep(360);
    await capture('05-settings.png', '设置弹层（质量 / 语言 / 辅助 / 触感）');
    await page.evaluate("document.querySelector('.golf-modal-settings [data-act=\"modal-close\"]')?.click()");
    await sleep(240);

    // 3) 18 洞巡回（主图）
    await page.evaluate("window.__golf3d.startTour('garden')");
    await sleep(1300);
    await capture('06-play-start.png', '巡回模式开局（花园第 1 洞 · 瞄准线初始）');
    await page.evaluate('window.__golf3d.hint()');
    await sleep(520);
    await capture('390x844-ultra.png', '花园世界 · 提示球路与瞄准辅助（旗舰登记表主图）');
    await capture('07-play-hint.png', '瞄准辅助（提示球路 / 落点 / 引导线）');
    await page.evaluate("(() => { const el = document.querySelector('#golf-power'); el.value = '72'; el.dispatchEvent(new Event('input', { bubbles: true })); })()");
    await sleep(160);
    await page.evaluate("document.querySelector('[data-act=\"shoot\"]')?.click()");
    await sleep(360);
    await capture('08-shot-roll.png', '出杆击球 · 球体滚动瞬间');
    await waitAiming(12000);
    await sleep(700);
    await page.evaluate('window.__golf3d.hint()');
    await sleep(460);
    await capture('09-after-shot.png', '出杆后下一杆 · 提示线路');
    await page.evaluate("document.querySelector('[data-act=\"pause\"]')?.click()");
    await sleep(380);
    await capture('10-pause.png', '暂停弹层');
    await page.evaluate("document.querySelector('.golf-modal-sheet [data-act=\"resume\"]')?.click()");
    await sleep(260);
    await page.evaluate('window.__golf3d.skipToResult()');
    await sleep(700);
    await capture('11-result.png', '巡回结算（星级 / 得分 / 新纪录）');
    await page.evaluate("document.querySelector('.golf-modal-result [data-act=\"to-menu\"]')?.click()");
    await sleep(600);

    // 4) 海岛 / 太空 / 每日 / 一杆挑战（巡回固定为 花园→海岛→太空，单世界画面用每日一洞的日期键落到对应世界球洞）
    await page.evaluate("window.__golf3d.startDaily('2026-12-30')");
    await sleep(1400);
    await page.evaluate('window.__golf3d.hint()');
    await sleep(520);
    await capture('12-play-island-daily.png', '海岛世界 · 每日一洞（island-2）');
    await page.evaluate('window.__golf3d.toMenu()');
    await sleep(500);
    await page.evaluate("window.__golf3d.startDaily('2026-12-01')");
    await sleep(1400);
    await page.evaluate('window.__golf3d.hint()');
    await sleep(520);
    await capture('13-play-space-daily.png', '太空世界 · 每日一洞（space-4）');
    await page.evaluate('window.__golf3d.toMenu()');
    await sleep(500);
    await page.evaluate('window.__golf3d.startDaily()');
    await sleep(1400);
    await page.evaluate('window.__golf3d.hint()');
    await sleep(520);
    await capture('14-play-daily.png', '每日一洞（今日确定性球洞）');
    await page.evaluate('window.__golf3d.toMenu()');
    await sleep(500);
    await page.evaluate('window.__golf3d.startAce()');
    await sleep(1300);
    await page.evaluate('window.__golf3d.hint()');
    await sleep(520);
    await capture('15-play-ace.png', '一杆挑战（9 个一杆洞）');
    await page.evaluate('window.__golf3d.toMenu()');
    await sleep(500);

    // 5) 多视口
    const vps = [
      { name: '16-landscape-menu.png', w: 844, h: 390, label: '横屏手机 844×390 主菜单', menu: true },
      { name: '17-landscape-play-ultra.png', w: 844, h: 390, label: '横屏手机 844×390 游玩（超宽取景 · 花园）', daily: null },
      { name: '18-landscape-island-play.png', w: 844, h: 390, label: '横屏手机 844×390 · 海岛世界', daily: '2026-12-30' },
      { name: '19-tablet-1024x768.png', w: 1024, h: 768, label: '平板 1024×768 游玩 · 太空世界', daily: '2026-12-01' },
      { name: '20-small-320x568-menu.png', w: 320, h: 568, label: '小屏手机 320×568 主菜单', menu: true },
      { name: '21-small-320x568-play.png', w: 320, h: 568, label: '小屏手机 320×568 游玩 · 花园', daily: null },
      { name: '22-ipad-pro-1024x1366.png', w: 1024, h: 1366, label: '平板竖屏 1024×1366 游玩 · 海岛', daily: '2026-12-30' },
    ];
    for (const vp of vps) {
      await page.evaluate('window.__golf3d.toMenu()');
      await page.setMetrics(vp.w, vp.h, vp.w >= 1000 ? 1.5 : 2, true);
      await page.evaluate("window.dispatchEvent(new Event('resize'))");
      await sleep(700);
      if (!vp.menu) {
        await page.evaluate(vp.daily ? `window.__golf3d.startDaily('${vp.daily}')` : "window.__golf3d.startTour('garden')");
        await sleep(1500);
        await page.evaluate('window.__golf3d.hint()');
        await sleep(560);
      }
      await capture(vp.name, vp.label, { w: vp.w, h: vp.h });
    }

    const metrics = { suite: 'golf3d-shots', generatedAt: new Date().toISOString(), appVersion, stamp, shots: results, errors: await page.evalJson('window.__golf3d.errors') };
    writeFileSync(join(outDir, 'metrics.json'), `${JSON.stringify(metrics, null, 2)}\n`, 'utf8');
    console.log(`[golf3d-shots] PASS ${results.length} shots → docs/shots/golf3d/ (errors=${metrics.errors.length})`);
    if (metrics.errors.length > 0) process.exitCode = 1;
  } finally {
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[golf3d-shots] FATAL', error?.stack ?? error);
  process.exit(2);
});