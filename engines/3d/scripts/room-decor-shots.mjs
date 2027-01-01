#!/usr/bin/env node
// 0.24.0 旗舰 16 room-decor（房间装扮 / Cozy Room）截图矩阵（npm run shots:room-decor）
// 产出：docs/shots/room-decor/*.png（其中 390x844-ultra.png 为旗舰登记表主图）+ metrics.json。
// 用法：node scripts/room-decor-shots.mjs [--no-build]

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const appDir = join(root, 'apps', 'room-decor');
const distDir = join(appDir, 'dist');
const outDir = join(root, 'docs', 'shots', 'room-decor');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const INFO_EXPR = `(() => {
  const H = window.__roomDecor; const app = document.getElementById('app');
  const s = H.getState(); const sc = s.scene || {}; const st = sc.stats || sc;
  return { phase: app.dataset.phase, mode: s.mode, quality: s.quality, modal: s.modal, time: s.time, wallpaper: s.wallpaper, flooring: s.flooring, itemCount: s.itemCount, score: s.score, stars: s.stars, spent: s.budgetSpent, budget: s.budget, placing: s.placing, ghost: s.ghost, ghostValid: s.ghostValid, selectedUid: s.selectedUid, vfit: app.dataset.vfit, vframe: app.dataset.vframe, layout: s.layout ? { fits: s.layout.fits, clipped: s.layout.clipped } : null, stats: { calls: st.calls, triangles: st.triangles, textures: sc.textures ?? st.textures, geometries: st.geometries, postfx: st.postfx, items: sc.items, lights: sc.lights, dayMix: sc.dayMix, quality: sc.quality ?? st.quality, dpr: st.dpr }, errors: H.errors.length };
})()`;

async function main() {
  if (!noBuild) {
    console.log('[room-decor-shots] vite build apps/room-decor …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/room-decor/dist');
  mkdirSync(outDir, { recursive: true });

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-room-shots-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?capture=1&governor=0&nosw=1`);
    await page.waitFor("window.__roomDecor && window.__roomDecor.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    await sleep(1800);
    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(200);

    const results = [];
    const capture = async (name, label, extra = {}) => {
      const file = join(outDir, name);
      await page.screenshot(file);
      const info = await page.evalJson(INFO_EXPR);
      const bytes = statSync(file).size;
      results.push({ file: name, label, viewport: `${extra.w ?? 390}×${extra.h ?? 844} @${extra.dpr ?? 2}`, info, bytes, ...extra.extra });
      console.log(`[room-decor-shots] ${name} ${info.phase}/${info.mode} quality=${info.stats.quality} calls=${info.stats.calls} tris=${info.stats.triangles} items=${info.itemCount} score=${info.score} modal=${info.modal} fits=${info.layout?.fits} ${Math.round(bytes / 1024)}KB`);
    };

    // 1) 主菜单三模式
    await capture('01-menu-free.png', '主菜单 · 自由装修');
    await page.evaluate("window.__roomDecor.setMenuMode('task')");
    await sleep(1400);
    await capture('02-menu-task.png', '主菜单 · 主题任务');
    await page.evaluate("window.__roomDecor.setMenuMode('daily')");
    await sleep(1400);
    await capture('03-menu-daily.png', '主菜单 · 每日挑战');

    // 2) 菜单弹层
    await page.evaluate('window.__roomDecor.openHowto()');
    await sleep(420);
    await capture('04-howto.png', '玩法说明弹层');
    await page.evaluate('window.__roomDecor.closeModal()');
    await sleep(220);
    await page.evaluate('window.__roomDecor.openSettings()');
    await sleep(420);
    await capture('05-settings.png', '设置弹层（语言 / 画质 / 触感 / 样板间 / 移轴）');
    await page.evaluate('window.__roomDecor.closeModal()');
    await sleep(220);
    await page.evaluate('window.__roomDecor.openTasks()');
    await sleep(460);
    await capture('06-tasks.png', '主题任务列表（8 大主题）');
    await page.evaluate('window.__roomDecor.closeModal()');
    await sleep(220);
    await page.evaluate('window.__roomDecor.openDaily()');
    await sleep(460);
    await capture('07-daily.png', '每日挑战弹层');
    await page.evaluate('window.__roomDecor.closeModal()');
    await sleep(220);

    // 3) 自由装修 · 样板间
    await page.evaluate("window.__roomDecor.setMenuMode('free'); window.__roomDecor.startFree()");
    await sleep(2000);
    await capture('08-play-free.png', '自由装修 · 样板间起步（10 件家具）');

    // 4) 选家具 → 幽灵 → 放下 → 选中快捷条
    await page.evaluate("window.__roomDecor.pickItem('armchair')");
    await sleep(300);
    await page.evaluate('window.__roomDecor.ghostTo(160, 520)');
    await sleep(500);
    await capture('09-place-ghost.png', '待放置状态：家具幽灵 + 吸附网格 + 槽位提示');
    await page.evaluate('window.__roomDecor.dropGhost()');
    await sleep(700);
    await capture('10-drop-place.png', '落位瞬间（弹入动画 + 提示条）');
    await page.evaluate("(() => { const H = window.__roomDecor; H.cancelPlacing(); const s = H.getState(); const last = s.items[s.items.length - 1]; if (last) H.select(last.uid); })()");
    await sleep(700);
    await capture('11-selected-quickbar.png', '选中家具：快捷条（旋转 / 换色 / 删除）+ 选中描边');
    await page.evaluate("document.querySelector('.rm-goals')?.setAttribute('hidden', '')");
    await page.evaluate("document.querySelector('.rm-quickbar [data-act=\"recolor\"]')?.click()");
    await sleep(600);
    await capture('12-recolor.png', '快捷换色即时生效');

    // 5) 装修面板 / 评分 / 分享 / 照片
    await page.evaluate("document.querySelector('.rm-decorbtn')?.click()");
    await sleep(460);
    await capture('13-decor-sheet.png', '装修面板（壁纸 / 地板 / 昼夜 / 分享 / 拍照）');
    await page.evaluate("document.querySelector('.rm-modal [data-act=\"set-time\"][data-v=\"night\"]')?.click()");
    await sleep(1500);
    await capture('14-decor-night-switch.png', '装修面板内切换昼夜 → 夜晚暖光实时过渡');
    await page.evaluate('window.__roomDecor.closeModal()');
    await sleep(300);
    await page.evaluate('window.__roomDecor.openScore()');
    await sleep(500);
    await capture('15-score-sheet.png', '六维评分面板（评分 / 星级 / 维度条 / 建议）');
    await page.evaluate('window.__roomDecor.closeModal()');
    await sleep(250);
    await page.evaluate('window.__roomDecor.openShare()');
    await sleep(500);
    await capture('16-share-sheet.png', '分享码弹层（导出 / 导入粘贴）');
    await page.evaluate('window.__roomDecor.closeModal()');
    await sleep(250);
    await page.evaluate("document.querySelector('.rm-decorbtn')?.click()");
    await sleep(400);
    await page.evaluate("document.querySelector('.rm-modal [data-act=\"take-photo\"]')?.click()");
    await sleep(900);
    await capture('17-photo.png', '3D 拍照（移轴 / 高清 dataURL 导出）');
    await page.evaluate('window.__roomDecor.closeModal()');
    await sleep(300);

    // 6) 主题任务：cozy-night 参考解 → 结算 → 夜间主图
    await page.evaluate("window.__roomDecor.startTask('cozy-night')");
    await sleep(900);
    await capture('18-task-start.png', '主题任务开局：cozy-night（空房间 + 预算 + 目标）');
    await page.evaluate('window.__roomDecor.solveTask()');
    await sleep(1700);
    await capture('19-result.png', '主题达成结算（三星 / 评分 / 六维 / 新纪录）');
    await page.evaluate('window.__roomDecor.closeModal()');
    await page.evaluate("window.__roomDecor.setTime('night')");
    await sleep(1700);
    await capture('390x844-ultra.png', '旗舰 16 主图：房间装扮 · cozy-night 夜景（灯光 / Bloom / 暖调氛围）');
    await capture('20-play-night.png', '主题房间夜景全景（cozy-night 参考解）');
    await page.evaluate('window.__roomDecor.setWallpaper(2); window.__roomDecor.setFlooring(2)');
    await sleep(1200);
    await capture('21-dusk-palette.png', '切换暮色壁纸 + 胡桃木地板（昼夜与换肤实时生效）');

    // 7) 每日挑战
    await page.evaluate('window.__roomDecor.enterMenu()');
    await sleep(700);
    await page.evaluate("window.__roomDecor.setMenuMode('daily'); window.__roomDecor.startDaily()");
    await sleep(900);
    await capture('22-daily-play.png', '每日挑战 · 今日确定性房间');
    await page.evaluate('window.__roomDecor.enterMenu()');
    await sleep(500);

    // 8) 多视口
    const vps = [
      { name: '23-landscape-menu.png', w: 844, h: 390, label: '横屏手机 844×390 主菜单', menu: true },
      { name: '24-landscape-play.png', w: 844, h: 390, label: '横屏手机 844×390 主题任务（cozy-night）', task: 'cozy-night' },
      { name: '25-tablet-1024x768.png', w: 1024, h: 768, label: '平板 1024×768 主题任务（cream-morning）', task: 'cream-morning' },
      { name: '26-small-320x568-menu.png', w: 320, h: 568, label: '小屏手机 320×568 主菜单', menu: true },
      { name: '27-small-320x568-play.png', w: 320, h: 568, label: '小屏手机 320×568 主题任务（boho-lounge）', task: 'boho-lounge' },
      { name: '28-ipad-pro-1024x1366.png', w: 1024, h: 1366, label: '平板竖屏 1024×1366 主题任务（botanical-corner）', task: 'botanical-corner' },
    ];
    for (const vp of vps) {
      await page.evaluate('window.__roomDecor.closeModal(); window.__roomDecor.enterMenu()');
      await page.setMetrics(vp.w, vp.h, vp.w >= 1000 ? 1.5 : 2, true);
      await page.evaluate("window.dispatchEvent(new Event('resize'))");
      await sleep(900);
      if (vp.menu) {
        await page.evaluate("window.__roomDecor.setMenuMode('free')");
        await sleep(1200);
      } else {
        await page.evaluate(`window.__roomDecor.startTask('${vp.task}'); window.__roomDecor.autoFurnish()`);
        await sleep(2900);
      }
      await capture(vp.name, vp.label, { w: vp.w, h: vp.h, dpr: vp.w >= 1000 ? 1.5 : 2 });
    }

    const metrics = { suite: 'room-decor-shots', generatedAt: new Date().toISOString(), appVersion, stamp, shots: results, errors: await page.evalJson('window.__roomDecor.errors') };
    writeFileSync(join(outDir, 'metrics.json'), `${JSON.stringify(metrics, null, 2)}\n`, 'utf8');
    console.log(`[room-decor-shots] PASS ${results.length} shots → docs/shots/room-decor/ (errors=${metrics.errors.length})`);
    if (metrics.errors.length > 0) {
      console.log(JSON.stringify(metrics.errors));
      process.exitCode = 1;
    }
  } finally {
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[room-decor-shots] FATAL', error?.stack ?? error);
  process.exit(2);
});