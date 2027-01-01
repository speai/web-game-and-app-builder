#!/usr/bin/env node
// 0.20.0 旗舰 12 td3d（立体塔防 / Tower Defense 3D）截图矩阵（npm run shots:td3d）
// 产出：docs/shots/td3d/*.png（其中 390x844-ultra.png 为旗舰登记表主图）+ metrics.json。
// 用法：node scripts/td3d-shots.mjs [--no-build]

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const appDir = join(root, 'apps', 'td3d');
const distDir = join(appDir, 'dist');
const outDir = join(root, 'docs', 'shots', 'td3d');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const INFO_EXPR = `(() => {
  const H = window.__td3d; const app = document.getElementById('app');
  const s = H.getState(); const st = H.stageStats(); const si = H.sceneInfo();
  return { phase: app.dataset.phase, mode: app.dataset.mode, theme: app.dataset.theme, level: app.dataset.level, wave: app.dataset.wave, lives: s.lives, gold: s.gold, wavePhase: s.wavePhase, kills: s.kills, towers: s.towers, enemies: s.enemies, score: s.score, quality: app.dataset.quality, vfit: app.dataset.vfit, scene: { theme: si.theme, merged: si.mergedStatic, pathTiles: si.pathTiles, bound: si.texturesBound, particles: si.particles }, stats: { calls: st.calls, triangles: st.triangles, textures: st.textures, geometries: st.geometries, postfx: st.postfx }, errors: H.errors.length };
})()`;

async function main() {
  if (!noBuild) {
    console.log('[td3d-shots] vite build apps/td3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/td3d/dist');
  mkdirSync(outDir, { recursive: true });

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-td-shots-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?capture=1&governor=0`);
    await page.waitFor("window.__td3d && window.__td3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    await sleep(1000);
    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(150);

    const results = [];
    const capture = async (name, label, extra = {}) => {
      const file = join(outDir, name);
      await page.screenshot(file);
      const info = await page.evalJson(INFO_EXPR);
      const bytes = statSync(file).size;
      results.push({ file: name, label, viewport: `${extra.w ?? 390}×${extra.h ?? 844} @2`, info, bytes, ...extra.extra });
      console.log(`[td3d-shots] ${name} ${info.phase}/${info.mode}/${info.theme} calls=${info.stats.calls} tris=${info.stats.triangles} vfit=${info.vfit} ${Math.round(bytes / 1024)}KB`);
    };

    // 1) 菜单三主题
    await capture('01-menu-grass.png', '主菜单 · 翠风草原预览');
    for (const th of ['snow', 'lava']) {
      await page.evaluate(`window.__td3d.setTheme('${th}')`);
      await sleep(800);
      await capture(`02-menu-${th}.png`, `主菜单 · ${th === 'snow' ? '霜峰雪原' : '熔心火山'}预览`);
    }
    await page.evaluate("window.__td3d.setTheme('grass')");
    await sleep(650);
    // 2) 关卡选择 / 玩法
    await page.evaluate("document.querySelector('[data-act=\"menu-campaign\"]')?.click()");
    await sleep(320);
    await capture('03-levels.png', '战役关卡选择（三主题 12 关）');
    await page.evaluate("document.querySelector('[data-act=\"sheet-back\"]')?.click()");
    await sleep(200);
    await page.evaluate("document.querySelector('[data-act=\"menu-howto\"]')?.click()");
    await sleep(260);
    await capture('04-howto.png', '玩法说明弹层');
    await page.evaluate("document.querySelector('[data-act=\"sheet-back\"]')?.click()");
    await sleep(200);

    // 3) 游玩 · 草原（主图）：建塔中 + 开波战斗
    await page.evaluate("window.__td3d.start('campaign', { levelId: 'grass-1' })");
    await sleep(750);
    await capture('05-play-grass-start.png', '翠风草原 1 章开局（13×9 浮岛 / 5 塔商店）');
    await page.evaluate("document.querySelector('.td-shop-btn[data-val=\"arrow\"]')?.click()");
    await sleep(180);
    await page.evaluate("window.__td3d.buildCell(5, 4, 'arrow'); window.__td3d.buildCell(6, 4, 'arrow'); window.__td3d.buildCell(4, 5, 'cannon'); window.__td3d.buildCell(7, 5, 'frost'); window.__td3d.selectTowerType(null);");
    await sleep(200);
    await page.evaluate("window.__td3d.selectTower(1)");
    await sleep(350);
    await capture('06-play-grass-panel.png', '选中箭塔 · 详情面板（升级 / 出售 / 射程环）');
    await page.evaluate("window.__td3d.selectTowerType(null); window.__td3d.autoPlay(true); window.__td3d.setSpeed(3);");
    await page.evaluate("document.querySelector('[data-act=\"hud-start-wave\"]')?.click()");
    const t0 = Date.now();
    while (Date.now() - t0 < 14000) {
      const k = await page.evaluate("window.__td3d.getState().kills");
      if (k >= 2) break;
      await sleep(150);
    }
    await sleep(120);
    await page.evaluate("window.__td3d.autoPlay(false)");
    await page.evaluate("window.__td3d.setSpeed(1)");
    await sleep(180);
    await capture('390x844-ultra.png', '翠风草原 · 多塔守波实战（旗舰登记表主图）');
    await capture('07-play-grass-fight.png', '翠风草原 · 对战中（3× 托管后停拍）');

    // 4) 暂停 / 结算
    await page.evaluate("document.querySelector('[data-act=\"hud-pause\"]')?.click()");
    await sleep(300);
    await capture('08-pause.png', '暂停弹层');
    await page.evaluate("document.querySelector('[data-act=\"pause-resume\"]')?.click()");
    await sleep(220);
    await page.evaluate("window.__td3d.finishWith('victory')");
    await sleep(650);
    await capture('09-result.png', '胜利结算（星级 / 得分 / 新纪录）');
    await page.evaluate("document.querySelector('[data-act=\"result-menu\"]')?.click()");
    await sleep(400);

    // 5) 雪原 / 火山 游玩
    for (const [th, lvl, tag] of [['snow', 'snow-1', 'snow'], ['lava', 'lava-1', 'lava']]) {
      await page.evaluate(`window.__td3d.start('campaign', { levelId: '${lvl}' })`);
      await sleep(650);
      await page.evaluate("window.__td3d.buildCell(5, 4, 'arrow'); window.__td3d.buildCell(6, 4, 'cannon'); window.__td3d.buildCell(4, 5, 'frost'); window.__td3d.buildCell(7, 5, 'tesla'); window.__td3d.buildCell(5, 6, 'flame'); window.__td3d.autoPlay(true); window.__td3d.setSpeed(3);");
      await sleep(350);
      await page.evaluate("document.querySelector('[data-act=\"hud-start-wave\"]')?.click()");
      const t1 = Date.now();
      while (Date.now() - t1 < 8000) {
        const k = await page.evaluate("window.__td3d.getState().kills");
        if (k >= 1) break;
        await sleep(150);
      }
      await sleep(250);
      await capture(`10-play-${tag}.png`, `${tag === 'snow' ? '霜峰雪原' : '熔心火山'} · 五塔防线实战`);
      await page.evaluate("window.__td3d.autoPlay(false); window.__td3d.setSpeed(1); window.__td3d.toMenu();");
      await sleep(300);
    }

    // 6) 多视口：横屏手机 / 平板 / 小屏
    const vps = [
      { name: '11-landscape-844x390.png', w: 844, h: 390, label: '横屏手机 844×390 游玩' },
      { name: '12-tablet-1024x768.png', w: 1024, h: 768, label: '平板 1024×768 游玩' },
      { name: '13-small-320x568.png', w: 320, h: 568, label: '小屏手机 320×568 游玩' },
      { name: '14-ipad-pro-1024x1366.png', w: 1024, h: 1366, label: '平板竖屏 1024×1366 游玩' },
    ];
    for (const vp of vps) {
      await page.setMetrics(vp.w, vp.h, 2, true);
      await page.evaluate("window.dispatchEvent(new Event('resize'))");
      await sleep(400);
      await page.evaluate("window.__td3d.start('campaign', { levelId: 'grass-1' })");
      await sleep(650);
      await page.evaluate("window.__td3d.buildCell(5, 4, 'arrow'); window.__td3d.buildCell(6, 4, 'arrow'); window.__td3d.buildCell(4, 5, 'cannon');");
      await sleep(300);
      await page.evaluate("document.querySelector('[data-act=\"hud-start-wave\"]')?.click()");
      await sleep(1500);
      await capture(vp.name, vp.label, { w: vp.w, h: vp.h });
      await page.evaluate("window.__td3d.toMenu()");
      await sleep(260);
    }

    const metrics = { suite: 'td3d-shots', generatedAt: new Date().toISOString(), appVersion, stamp, shots: results, errors: await page.evalJson('window.__td3d.errors') };
    writeFileSync(join(outDir, 'metrics.json'), `${JSON.stringify(metrics, null, 2)}\n`, 'utf8');
    console.log(`[td3d-shots] PASS ${results.length} shots → docs/shots/td3d/ (errors=${metrics.errors.length})`);
    if (metrics.errors.length > 0) process.exitCode = 1;
  } finally {
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[td3d-shots] FATAL', error?.stack ?? error);
  process.exit(2);
});
