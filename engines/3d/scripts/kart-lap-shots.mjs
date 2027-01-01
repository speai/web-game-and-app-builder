#!/usr/bin/env node
// 0.25.0 旗舰 17 kart-lap（迷你卡丁 / Kart Lap）截图矩阵（npm run shots:kart-lap）
// 产出：docs/shots/kart-lap/*.png（其中 390x844-ultra.png 为旗舰登记表主图）+ metrics.json。
// 用法：node scripts/kart-lap-shots.mjs [--no-build]

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const appDir = join(root, 'apps', 'kart-lap');
const distDir = join(appDir, 'dist');
const outDir = join(root, 'docs', 'shots', 'kart-lap');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const INFO_EXPR = `(() => {
  const H = window.__kartLap; const app = document.getElementById('app');
  const s = H.snapshot(); const st = s.stats || {}; const sg = s.stage || {};
  const modal = document.querySelector('.kl-modal:not([hidden])')?.dataset.modal ?? null;
  return { screen: s.screen, phase: s.phase, appPhase: app.dataset.phase, mode: s.mode, track: s.track, racePhase: s.racePhase, lap: s.lap, laps: s.laps, position: s.position, totalKarts: s.totalKarts, speed: s.speed, stats: { calls: st.calls, triangles: st.triangles, textures: st.textures, geometries: st.geometries, props: st.props, karts: st.karts, lights: st.lights, quality: st.quality, dpr: st.dpr, postfx: st.postfx }, stage: { quality: sg.quality, dpr: sg.dpr, postfx: sg.postfx, flags: sg.postfxState?.flags ?? null, env: sg.env?.name ?? sg.env ?? null }, modal, result: s.result, errors: H.errors.length };
})()`;

async function main() {
  if (!noBuild) {
    console.log('[kart-lap-shots] vite build apps/kart-lap …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/kart-lap/dist');
  mkdirSync(outDir, { recursive: true });

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-kart-shots-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?capture=1&governor=0&nosw=1`);
    await page.waitFor("window.__kartLap && window.__kartLap.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    await sleep(2200);
    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(200);

    const results = [];
    const capture = async (name, label, extra = {}) => {
      const file = join(outDir, name);
      await page.screenshot(file);
      const info = await page.evalJson(INFO_EXPR);
      const bytes = statSync(file).size;
      results.push({ file: name, label, viewport: `${extra.w ?? 390}×${extra.h ?? 844} @${extra.dpr ?? 2}`, info, bytes, ...extra.extra });
      console.log(`[kart-lap-shots] ${name} ${info.screen}/${info.mode}/${info.track} lap=${info.lap}/${info.laps} pos=${info.position}/${info.totalKarts} q=${info.stats.quality} calls=${info.stats.calls} tris=${info.stats.triangles} modal=${info.modal} ${Math.round(bytes / 1024)}KB`);
    };
    const click = (sel) => page.evaluate(`document.querySelector(${JSON.stringify(sel)})?.click()`);
    const startRace = async (mode, track) => {
      await page.evaluate(`window.__kartLap.start(${JSON.stringify(mode)}, ${track ? JSON.stringify(track) : 'undefined'})`);
      await page.waitFor("window.__kartLap.snapshot().screen === 'race'", 15000, `race ${mode}/${track ?? ''}`);
    };

    // 1) 主菜单三主题
    await capture('01-menu-coast.png', '主菜单 · 金湾海岸（默认主题）');
    await page.evaluate("window.__kartLap.pickTrack('neon')");
    await sleep(1800);
    await capture('02-menu-neon.png', '主菜单 · 霓虹都市');
    await page.evaluate("window.__kartLap.pickTrack('snow')");
    await sleep(1800);
    await capture('03-menu-snow.png', '主菜单 · 雪山回环');

    // 2) 模式切换 & 弹层
    await page.evaluate("window.__kartLap.pickMode('cup'); window.__kartLap.pickTrack('coast')");
    await sleep(1400);
    await capture('04-menu-cup.png', '主菜单 · 切换杯赛模式（金湾海岸 → 霓虹 → 雪山）');
    await page.evaluate("window.__kartLap.pickMode('time')");
    await sleep(600);
    await click('.kl-top-actions [data-act="settings"]');
    await sleep(520);
    await capture('05-settings.png', '设置弹层（画质 / 音量 / 音效 / 触感 / 辅助 / 语言 / 重置存档）');
    await click('[data-modal="settings"] [data-act="close-modal"]');
    await sleep(320);

    // 3) 比赛实拍（自动驾驶）
    const shootRace = async (track, label) => {
      await startRace('time', track);
      await page.evaluate('window.__kartLap.setAuto(true)');
      await sleep(5600);
      await capture(`06-race-${track}-a.png`, `${label} · 计时赛 起步后 5.6s（发车 / 弯道 / HUD 与触控键）`);
      await sleep(5200);
      await capture(`07-race-${track}-b.png`, `${label} · 计时赛 10.8s（中段巡航）`);
      await page.evaluate('window.__kartLap.setAuto(false)');
      await sleep(160);
      await page.evaluate('window.__kartLap.pause()');
      await sleep(520);
      if (track === 'coast') await capture('08-pause.png', '暂停弹层：继续 / 重新开始 / 音效 / 触感 / 退出比赛');
      await page.evaluate('window.__kartLap.resume()');
      await sleep(400);
      await page.evaluate('window.__kartLap.autoFinish()');
      await sleep(1300);
      if (track === 'coast') await capture('09-result-time.png', '计时赛结算：星级 / 完赛时间 / 最快单圈 / 个人最佳');
      await page.evaluate('window.__kartLap.menu()');
      await page.waitFor("window.__kartLap.snapshot().screen === 'menu'", 9000, 'menu');
      await sleep(700);
    };
    await shootRace('coast', '金湾海岸');
    await shootRace('neon', '霓虹都市');
    await page.evaluate("window.__kartLap.pickTrack('snow')");
    await sleep(1600);
    await startRace('time', 'snow');
    await page.evaluate('window.__kartLap.setAuto(true)');
    await sleep(7200);
    await capture('390x844-ultra.png', '旗舰 17 主图：迷你卡丁 · 雪山回环（极光 / 雪山 / Bloom / SMAA）');
    await capture('10-race-snow.png', '雪山回环 · 计时赛 7.2s（主图同帧实拍）');
    await page.evaluate('window.__kartLap.setAuto(false)');
    await sleep(120);
    await page.evaluate('window.__kartLap.autoFinish()');
    await sleep(1300);
    await capture('11-result-snow.png', '雪山回环 · 计时赛结算');
    await page.evaluate('window.__kartLap.menu()');
    await page.waitFor("window.__kartLap.snapshot().screen === 'menu'", 9000, 'menu');

    // 4) 杯赛三站
    await startRace('cup');
    await page.evaluate('window.__kartLap.setAuto(true)');
    await sleep(5200);
    await capture('12-cup-round1-coast.png', '杯赛第 1 站 · 金湾海岸（4 车同场）');
    await page.evaluate('window.__kartLap.setAuto(false); window.__kartLap.autoFinish()');
    await sleep(1300);
    await capture('13-cup-result-round1.png', '杯赛第 1 站结算：排名 / 积分 / 下一站入口');
    await page.evaluate('window.__kartLap.next()');
    await page.waitFor("window.__kartLap.snapshot().track === 'neon' && window.__kartLap.snapshot().screen === 'race'", 12000, 'cup round2');
    await page.evaluate('window.__kartLap.setAuto(true)');
    await sleep(5600);
    await capture('14-cup-round2-neon.png', '杯赛第 2 站 · 霓虹都市');
    await page.evaluate('window.__kartLap.setAuto(false); window.__kartLap.autoFinish()');
    await sleep(900);
    await page.evaluate('window.__kartLap.next()');
    await page.waitFor("window.__kartLap.snapshot().track === 'snow' && window.__kartLap.snapshot().screen === 'race'", 12000, 'cup round3');
    await page.evaluate('window.__kartLap.setAuto(true)');
    await sleep(5600);
    await capture('15-cup-round3-snow.png', '杯赛第 3 站 · 雪山回环');
    await page.evaluate('window.__kartLap.setAuto(false); window.__kartLap.autoFinish()');
    await sleep(1400);
    await capture('16-cup-final-result.png', '杯赛总决算：三站积分 / 总名次 / 奖杯');
    await page.evaluate('window.__kartLap.menu()');
    await page.waitFor("window.__kartLap.snapshot().screen === 'menu'", 9000, 'menu');

    // 5) 每日挑战
    await page.evaluate("window.__kartLap.pickMode('daily')");
    await sleep(1400);
    await capture('17-menu-daily.png', '主菜单 · 每日挑战（今日确定性赛道）');
    await startRace('daily');
    await page.evaluate('window.__kartLap.setAuto(true)');
    await sleep(5200);
    await capture('18-daily-race.png', '每日挑战 · 今日赛道实跑');
    await page.evaluate('window.__kartLap.setAuto(false); window.__kartLap.autoFinish()');
    await sleep(1300);
    await capture('19-daily-result.png', '每日挑战结算：今日最佳 / 连续打卡');
    await page.evaluate('window.__kartLap.menu()');
    await page.waitFor("window.__kartLap.snapshot().screen === 'menu'", 9000, 'menu');
    await sleep(600);

    // 6) 多视口
    const vps = [
      { name: '20-landscape-menu.png', w: 844, h: 390, label: '横屏手机 844×390 主菜单（左面板 + 右侧 3D 车阵）', menu: true, track: 'neon' },
      { name: '21-landscape-race.png', w: 844, h: 390, label: '横屏手机 844×390 比赛（金湾海岸）', race: true, track: 'coast' },
      { name: '22-tablet-1024x768-menu.png', w: 1024, h: 768, label: '平板 1024×768 主菜单（雪山回环）', menu: true, track: 'snow' },
      { name: '23-tablet-1024x768-race.png', w: 1024, h: 768, label: '平板 1024×768 比赛（霓虹都市）', race: true, track: 'neon' },
      { name: '24-small-320x568-menu.png', w: 320, h: 568, label: '小屏手机 320×568 主菜单（金湾海岸）', menu: true, track: 'coast' },
      { name: '25-small-320x568-race.png', w: 320, h: 568, label: '小屏手机 320×568 比赛（雪山回环）', race: true, track: 'snow' },
      { name: '26-ipad-pro-1024x1366-race.png', w: 1024, h: 1366, label: '平板竖屏 1024×1366 比赛（金湾海岸）', race: true, track: 'coast' },
    ];
    for (const vp of vps) {
      await page.evaluate('window.__kartLap.menu()');
      await page.waitFor("window.__kartLap.snapshot().screen === 'menu'", 9000, 'menu vp');
      await page.setMetrics(vp.w, vp.h, vp.w >= 1000 ? 1.5 : 2, true);
      await page.evaluate("window.dispatchEvent(new Event('resize'))");
      await sleep(500);
      if (vp.menu) {
        await page.evaluate(`window.__kartLap.pickMode('time'); window.__kartLap.pickTrack('${vp.track}')`);
        await sleep(2100);
      } else {
        await page.evaluate(`window.__kartLap.start('time', '${vp.track}')`);
        await page.waitFor("window.__kartLap.snapshot().screen === 'race'", 12000, `race vp ${vp.name}`);
        await page.evaluate('window.__kartLap.setAuto(true)');
        await sleep(6200);
      }
      await capture(vp.name, vp.label, { w: vp.w, h: vp.h, dpr: vp.w >= 1000 ? 1.5 : 2 });
      if (vp.race) {
        await page.evaluate('window.__kartLap.setAuto(false); window.__kartLap.menu()');
        await page.waitFor("window.__kartLap.snapshot().screen === 'menu'", 9000, 'menu vp end');
      }
    }

    const metrics = { suite: 'kart-lap-shots', generatedAt: new Date().toISOString(), appVersion, stamp, shots: results, errors: await page.evalJson('window.__kartLap.errors') };
    writeFileSync(join(outDir, 'metrics.json'), `${JSON.stringify(metrics, null, 2)}\n`, 'utf8');
    console.log(`[kart-lap-shots] PASS ${results.length} shots → docs/shots/kart-lap/ (errors=${metrics.errors.length})`);
    if (metrics.errors.length > 0) {
      console.log(JSON.stringify(metrics.errors));
      process.exitCode = 1;
    }
  } finally {
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[kart-lap-shots] FATAL', error?.stack ?? error);
  process.exit(2);
});