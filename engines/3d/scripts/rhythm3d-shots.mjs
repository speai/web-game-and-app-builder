#!/usr/bin/env node
// 0.23.0 旗舰 15 rhythm3d（立体音轨 / Beat Lane）截图矩阵（npm run shots:rhythm3d）
// 产出：docs/shots/rhythm3d/*.png（其中 390x844-ultra.png 为旗舰登记表主图）+ metrics.json。
// 用法：node scripts/rhythm3d-shots.mjs [--no-build]

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const appDir = join(root, 'apps', 'rhythm3d');
const distDir = join(appDir, 'dist');
const outDir = join(root, 'docs', 'shots', 'rhythm3d');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const INFO_EXPR = `(() => {
  const H = window.__rhythm3d; const app = document.getElementById('app');
  const s = H.getState(); const sc = s.scene || {};
  const st = sc.stats || sc;
  return { phase: app.dataset.phase, mode: app.dataset.mode, song: app.dataset.song, theme: app.dataset.theme, quality: app.dataset.quality, vfit: app.dataset.vfit, vframe: app.dataset.vframe, runPhase: s.runPhase, kernelPhase: s.phase, score: s.score, acc: s.accuracy, combo: s.combo, maxCombo: s.maxCombo, judged: s.judged, total: s.totalNotes, lives: s.livesLeft + '/' + s.livesMax, timeMs: s.timeMs, audioUnlocked: s.audioUnlocked, clockUsingCtx: s.clockUsingCtx, layout: s.layout ? { edgeL: s.layout.edgeL, edgeR: s.layout.edgeR, judgeY: s.layout.judgeY, spawnY: s.layout.spawnY, topY: s.layout.topY, ok: s.layout.ok } : null, stats: { calls: st.calls, triangles: st.triangles, textures: sc.texturesTotal ?? st.textures, geometries: st.geometries, postfx: st.postfx, bloom: st.postfxState?.bloom ?? null, chartNotes: sc.chartNotes, visibleNotes: sc.visibleNotes, eqBars: sc.eqBars, quality: st.quality, dpr: st.dpr }, errors: H.errors.length };
})()`;

async function main() {
  if (!noBuild) {
    console.log('[rhythm3d-shots] vite build apps/rhythm3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/rhythm3d/dist');
  mkdirSync(outDir, { recursive: true });

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-rhythm-shots-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?capture=1&governor=0&nosw=1`);
    await page.waitFor("window.__rhythm3d && window.__rhythm3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    await sleep(1800);
    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(200);

    const results = [];
    const capture = async (name, label, extra = {}) => {
      const file = join(outDir, name);
      await page.screenshot(file);
      const info = await page.evalJson(INFO_EXPR);
      const bytes = statSync(file).size;
      results.push({ file: name, label, viewport: `${extra.w ?? 390}×${extra.h ?? 844} @2`, info, bytes, ...extra.extra });
      console.log(`[rhythm3d-shots] ${name} ${info.phase}/${info.mode}/${info.theme}/${info.song} calls=${info.stats.calls} tris=${info.stats.triangles} notes=${info.stats.chartNotes}/${info.stats.visibleNotes} vfit=${info.vfit} ${Math.round(bytes / 1024)}KB`);
    };

    // 1) 主菜单三主题
    await capture('01-menu-neon.png', '主菜单 · 曲目挑战「霓虹脉冲」· 霓虹夜店舞台');
    await page.evaluate("window.__rhythm3d.setMenuMode('stage'); window.__rhythm3d.setSong('cyber-drift')");
    await sleep(1300);
    await capture('02-menu-cyber.png', '主菜单 · 「赛博漂移」· 复古赛博舞台');
    await page.evaluate("window.__rhythm3d.setSong('starlight-rush')");
    await sleep(1300);
    await capture('03-menu-cosmic.png', '主菜单 · 「星光冲刺」· 星门舞台');
    await page.evaluate("window.__rhythm3d.setMenuMode('daily')");
    await sleep(900);
    await capture('04-menu-daily.png', '主菜单 · 每日曲目模式（今日谱面）');
    await page.evaluate("window.__rhythm3d.setMenuMode('endless')");
    await sleep(900);
    await capture('05-menu-endless.png', '主菜单 · 无尽冲分模式');
    await page.evaluate("window.__rhythm3d.setMenuMode('stage'); window.__rhythm3d.setSong('neon-pulse')");
    await sleep(900);

    // 2) 玩法 / 设置
    await page.evaluate("document.querySelector('.r-menu [data-act=\"howto\"]')?.click()");
    await sleep(360);
    await capture('06-howto.png', '玩法说明弹层');
    await page.evaluate("document.querySelector('.r-modal [data-act=\"close-modal\"]')?.click()");
    await sleep(240);
    await page.evaluate("document.querySelector('.r-menu [data-act=\"settings\"]')?.click()");
    await sleep(360);
    await capture('07-settings.png', '设置弹层（画质 / 语言 / 速度 / 判定 / 生命 / 触感 / 延迟）');
    await page.evaluate("document.querySelector('.r-modal [data-act=\"close-modal\"]')?.click()");
    await sleep(240);

    // 3) 霓虹夜店 · 曲目挑战（主图）
    await page.evaluate("window.__rhythm3d.startStage('neon-pulse')");
    await sleep(900);
    await capture('08-countdown.png', '开局倒计时（3-2-1）');
    await page.evaluate('window.__rhythm3d.advance()');
    await page.evaluate('window.__rhythm3d.setAutoPlay(true)');
    await sleep(9600);
    await capture('390x844-ultra.png', '霓虹夜店 · 演奏中（音符落线 / 连击 / 打分 / 灯光，旗舰登记表主图）');
    await capture('09-play-neon.png', '霓虹夜店 · 演奏中（稍后时刻）');
    await page.evaluate("document.querySelector('.r-hud [data-act=\"pause\"]')?.click()");
    await sleep(420);
    await capture('10-pause.png', '暂停弹层');
    await page.evaluate("document.querySelector('.r-modal [data-act=\"resume\"]')?.click()");
    await sleep(300);
    await page.evaluate('window.__rhythm3d.skipToResult()');
    await sleep(900);
    await capture('11-result.png', '结算（评级 / 星级 / 得分 / 新纪录）');
    await page.evaluate("document.querySelector('.r-result [data-act=\"menu\"]')?.click()");
    await sleep(700);

    // 4) 复古赛博 · 每日曲目 / 星门 · 曲目挑战 / 无尽冲分
    await page.evaluate("window.__rhythm3d.startStage('cyber-drift')");
    await page.evaluate('window.__rhythm3d.advance()');
    await page.evaluate('window.__rhythm3d.setAutoPlay(true)');
    await sleep(10000);
    await capture('12-play-cyber.png', '复古赛博 · 演奏中（赛博漂移）');
    await page.evaluate('window.__rhythm3d.skipToResult()');
    await sleep(500);
    await page.evaluate("window.__rhythm3d.startStage('starlight-rush')");
    await page.evaluate('window.__rhythm3d.advance()');
    await page.evaluate('window.__rhythm3d.setAutoPlay(true)');
    await sleep(10200);
    await capture('13-play-cosmic.png', '星门舞台 · 演奏中（星光冲刺）');
    await page.evaluate('window.__rhythm3d.skipToResult()');
    await sleep(500);
    await page.evaluate('window.__rhythm3d.startDaily()');
    await page.evaluate('window.__rhythm3d.advance()');
    await page.evaluate('window.__rhythm3d.setAutoPlay(true)');
    await sleep(9600);
    await capture('14-play-daily.png', '每日曲目 · 演奏中（今日确定性谱面）');
    await page.evaluate('window.__rhythm3d.skipToResult()');
    await sleep(500);
    await page.evaluate('window.__rhythm3d.startEndless()');
    await page.evaluate('window.__rhythm3d.advance()');
    await page.evaluate('window.__rhythm3d.setAutoPlay(true)');
    await sleep(9600);
    await capture('15-play-endless.png', '无尽冲分 · 演奏中（90 秒生存）');
    await page.evaluate('window.__rhythm3d.enterMenu()');
    await sleep(600);

    // 5) 多视口
    const vps = [
      { name: '16-landscape-menu.png', w: 844, h: 390, label: '横屏手机 844×390 主菜单', menu: true },
      { name: '17-landscape-play.png', w: 844, h: 390, label: '横屏手机 844×390 演奏（霓虹脉冲）', song: 'neon-pulse' },
      { name: '18-tablet-1024x768.png', w: 1024, h: 768, label: '平板 1024×768 演奏（霓虹脉冲）', song: 'neon-pulse' },
      { name: '19-small-320x568-menu.png', w: 320, h: 568, label: '小屏手机 320×568 主菜单', menu: true },
      { name: '20-small-320x568-play.png', w: 320, h: 568, label: '小屏手机 320×568 演奏（霓虹脉冲）', song: 'neon-pulse' },
      { name: '21-ipad-pro-1024x1366.png', w: 1024, h: 1366, label: '平板竖屏 1024×1366 演奏（赛博漂移）', song: 'cyber-drift' },
    ];
    for (const vp of vps) {
      await page.evaluate('window.__rhythm3d.enterMenu()');
      await page.setMetrics(vp.w, vp.h, vp.w >= 1000 ? 1.5 : 2, true);
      await page.evaluate("window.dispatchEvent(new Event('resize'))");
      await sleep(700);
      if (!vp.menu) {
        await page.evaluate(`window.__rhythm3d.startStage('${vp.song}')`);
        await page.evaluate('window.__rhythm3d.advance()');
        await page.evaluate('window.__rhythm3d.setAutoPlay(true)');
        await sleep(9800);
      }
      await capture(vp.name, vp.label, { w: vp.w, h: vp.h });
    }

    const metrics = { suite: 'rhythm3d-shots', generatedAt: new Date().toISOString(), appVersion, stamp, shots: results, errors: await page.evalJson('window.__rhythm3d.errors') };
    writeFileSync(join(outDir, 'metrics.json'), `${JSON.stringify(metrics, null, 2)}\n`, 'utf8');
    console.log(`[rhythm3d-shots] PASS ${results.length} shots → docs/shots/rhythm3d/ (errors=${metrics.errors.length})`);
    if (metrics.errors.length > 0) {
      console.log(JSON.stringify(metrics.errors));
      process.exitCode = 1;
    }
  } finally {
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[rhythm3d-shots] FATAL', error?.stack ?? error);
  process.exit(2);
});