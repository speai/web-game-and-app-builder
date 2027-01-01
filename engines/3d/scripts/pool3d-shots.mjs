#!/usr/bin/env node
// 0.21.0 旗舰 13 pool3d（台球清台 / Pool Clear 3D）截图矩阵（npm run shots:pool3d）
// 产出：docs/shots/pool3d/*.png（其中 390x844-ultra.png 为旗舰登记表主图）+ metrics.json。
// 用法：node scripts/pool3d-shots.mjs [--no-build]

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const appDir = join(root, 'apps', 'pool3d');
const distDir = join(appDir, 'dist');
const outDir = join(root, 'docs', 'shots', 'pool3d');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const INFO_EXPR = `(() => {
  const H = window.__pool3d; const app = document.getElementById('app');
  const s = H.getState(); const st = H.stageStats(); const si = H.sceneInfo();
  return { phase: app.dataset.phase, mode: app.dataset.mode, theme: app.dataset.theme, score: s.score, shotCount: s.shotCount, pocketed: s.pocketedCount, phaseKernel: s.phase, quality: app.dataset.quality, vfit: app.dataset.vfit, scene: { theme: si.theme, merged: si.mergedStatic, bound: si.texturesBound, balls: si.ballsVisible, fitDistance: Math.round(si.fitDistance * 100) / 100, fitOk: si.fitOk, guide: si.guideVisible, yaw: Math.round(si.cameraYaw * 100) / 100 }, stats: { calls: st.calls, triangles: st.triangles, textures: st.textures, geometries: st.geometries, postfx: st.postfx }, errors: H.errors.length };
})()`;

async function main() {
  if (!noBuild) {
    console.log('[pool3d-shots] vite build apps/pool3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/pool3d/dist');
  mkdirSync(outDir, { recursive: true });

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-pool-shots-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?capture=1&governor=0&nosw=1`);
    await page.waitFor("window.__pool3d && window.__pool3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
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
      console.log(`[pool3d-shots] ${name} ${info.phase}/${info.mode}/${info.theme} calls=${info.stats.calls} tris=${info.stats.triangles} vfit=${info.vfit} ${Math.round(bytes / 1024)}KB`);
    };
    const waitAiming = async (ms = 9000) => {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) {
        const p = await page.evaluate('window.__pool3d.getState().phaseKernel');
        if (p === 'aiming' || p === 'ended') return p;
        await sleep(140);
      }
      return 'timeout';
    };

    // 1) 菜单三主题
    await capture('01-menu-classic.png', '主菜单 · 英伦球房预览');
    await page.evaluate("window.__pool3d.setTheme('neon')");
    await sleep(1200);
    await capture('02-menu-neon.png', '主菜单 · 赛博霓虹预览');
    await page.evaluate("window.__pool3d.setTheme('royal')");
    await sleep(1200);
    await capture('03-menu-royal.png', '主菜单 · 皇室酒红预览');
    await page.evaluate("window.__pool3d.setTheme('classic')");
    await sleep(900);

    // 2) 玩法 / 设置
    await page.evaluate("document.querySelector('[data-act=\"howto\"]')?.click()");
    await sleep(360);
    await capture('04-howto.png', '玩法说明弹层');
    await page.evaluate("document.querySelector('[data-act=\"modal-close\"]')?.click()");
    await sleep(240);
    await page.evaluate("document.querySelector('[data-act=\"settings\"]')?.click()");
    await sleep(360);
    await capture('05-settings.png', '设置弹层（质量 / 语言 / 辅助线 / 触感）');
    await page.evaluate("document.querySelector('[data-act=\"modal-close\"]')?.click()");
    await sleep(240);

    // 3) 清台模式（主图）
    await page.evaluate('window.__pool3d.startClear(\'classic\')');
    await sleep(1200);
    await capture('06-play-start.png', '清台模式开局（完整球堆 · 瞄准线初始）');
    await page.evaluate('window.__pool3d.hint()');
    await sleep(450);
    await capture('390x844-ultra.png', '英伦球房 · 提示规划线路（旗舰登记表主图）');
    await capture('07-play-aim.png', '瞄准辅助（母球线 / 幽灵球 / 目标环）');
    // 拖动力度条 + 点击击球按钮（真实交互）
    await page.evaluate("(() => { const el = document.querySelector('#pool-power'); el.value = '78'; el.dispatchEvent(new Event('input', { bubbles: true })); })()");
    await sleep(160);
    await page.evaluate("document.querySelector('[data-act=\"shoot\"]')?.click()");
    await sleep(900);
    await capture('08-break.png', '开球击打 · 球堆散开瞬间');
    await waitAiming(9000);
    await sleep(500);
    await page.evaluate('window.__pool3d.hint()');
    await sleep(400);
    await capture('09-after-break.png', '开球后下一杆 · 提示线路');
    await page.evaluate("document.querySelector('[data-act=\"pause\"]')?.click()");
    await sleep(380);
    await capture('10-pause.png', '暂停弹层');
    await page.evaluate("document.querySelector('[data-act=\"resume\"]')?.click()");
    await sleep(260);
    await page.evaluate('window.__pool3d.skipToResult()');
    await sleep(650);
    await capture('11-result-win.png', '清台结算（星级 / 得分 / 新纪录）');
    await page.evaluate("document.querySelector('[data-act=\"to-menu\"]')?.click()");
    await sleep(600);

    // 4) 限时霓虹 / 每日皇室
    await page.evaluate("window.__pool3d.startTimed('neon')");
    await sleep(1200);
    await page.evaluate('window.__pool3d.hint()');
    await sleep(450);
    await capture('12-play-neon-timed.png', '赛博霓虹 · 限时挑战（倒计时 HUD）');
    await page.evaluate('window.__pool3d.skipToResult()');
    await sleep(650);
    await capture('13-result-timed.png', '限时结算');
    await page.evaluate("document.querySelector('[data-act=\"to-menu\"]')?.click()");
    await sleep(500);
    await page.evaluate("window.__pool3d.setTheme('royal')");
    await sleep(600);
    await page.evaluate("window.__pool3d.startDaily()");
    await sleep(1600);
    await page.evaluate('window.__pool3d.hint()');
    await sleep(550);
    await capture('14-play-royal-daily.png', '皇室酒红 · 每日球局');
    await page.evaluate("window.__pool3d.toMenu()");
    await sleep(600);

    // 5) 多视口
    const vps = [
      { name: '15-landscape-menu.png', w: 844, h: 390, label: '横屏手机 844×390 主菜单', menu: true },
      { name: '16-landscape-play-ultra.png', w: 844, h: 390, label: '横屏手机 844×390 游玩（超宽取景）', theme: 'classic' },
      { name: '17-landscape-neon-play.png', w: 844, h: 390, label: '横屏手机 844×390 · 赛博霓虹', theme: 'neon' },
      { name: '18-tablet-1024x768.png', w: 1024, h: 768, label: '平板 1024×768 游玩', theme: 'royal' },
      { name: '19-small-320x568-menu.png', w: 320, h: 568, label: '小屏手机 320×568 主菜单', menu: true },
      { name: '20-small-320x568-play.png', w: 320, h: 568, label: '小屏手机 320×568 游玩', theme: 'classic' },
      { name: '21-ipad-pro-1024x1366.png', w: 1024, h: 1366, label: '平板竖屏 1024×1366 游玩', theme: 'neon' },
    ];
    for (const vp of vps) {
      await page.evaluate('window.__pool3d.toMenu()');
      await page.setMetrics(vp.w, vp.h, vp.w >= 1000 ? 1.5 : 2, true);
      await page.evaluate("window.dispatchEvent(new Event('resize'))");
      await sleep(700);
      if (!vp.menu) {
        await page.evaluate(`window.__pool3d.startClear('${vp.theme ?? 'classic'}')`);
        await sleep(1400);
        await page.evaluate('window.__pool3d.hint()');
        await sleep(550);
      }
      await capture(vp.name, vp.label, { w: vp.w, h: vp.h });
    }

    const metrics = { suite: 'pool3d-shots', generatedAt: new Date().toISOString(), appVersion, stamp, shots: results, errors: await page.evalJson('window.__pool3d.errors') };
    writeFileSync(join(outDir, 'metrics.json'), `${JSON.stringify(metrics, null, 2)}\n`, 'utf8');
    console.log(`[pool3d-shots] PASS ${results.length} shots → docs/shots/pool3d/ (errors=${metrics.errors.length})`);
    if (metrics.errors.length > 0) process.exitCode = 1;
  } finally {
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[pool3d-shots] FATAL', error?.stack ?? error);
  process.exit(2);
});