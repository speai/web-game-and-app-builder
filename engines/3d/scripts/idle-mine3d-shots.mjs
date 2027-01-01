#!/usr/bin/env node
// 0.26.0 旗舰 18 idle-mine3d（放置小矿 / Idle Mine 3D）截图矩阵（npm run shots:idle-mine3d）
// 产出：docs/shots/idle-mine3d/*.png（其中 390x844-ultra.png 为旗舰登记表主图）+ metrics.json。
// 用法：node scripts/idle-mine3d-shots.mjs [--no-build]

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const appDir = join(root, 'apps', 'idle-mine3d');
const distDir = join(appDir, 'dist');
const outDir = join(root, 'docs', 'shots', 'idle-mine3d');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const INFO_EXPR = `(() => {
  const H = window.__idleMine3d; const app = document.getElementById('app');
  const s = H.snapshot(); const st = s.stats || {}; const sg = s.stage || {};
  const modal = document.querySelector('.im-modal:not([hidden])')?.dataset.modal ?? null;
  return { screen: s.screen, phase: s.phase, appPhase: app.dataset.phase, mode: s.mode, theme: s.theme, ore: s.ore, depth: s.depth, layerMined: s.layerMined, layerGoal: s.layerGoal, timeLeft: s.timeLeft, upgrades: s.upgrades, stats: { calls: st.calls, triangles: st.triangles, textures: st.textures, geometries: st.geometries, props: st.props, lights: st.lights, quality: st.quality, dpr: st.dpr, postfx: st.postfx }, stage: { quality: sg.quality, dpr: sg.dpr, postfx: sg.postfx, flags: sg.postfxState?.flags ?? sg.flags ?? null, env: sg.env?.name ?? sg.env ?? null }, modal, result: s.result, errors: H.errors.length };
})()`;

async function main() {
  if (!noBuild) {
    console.log('[idle-mine3d-shots] vite build apps/idle-mine3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/idle-mine3d/dist');
  mkdirSync(outDir, { recursive: true });

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-idle-shots-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?capture=1&governor=0&nosw=1`);
    await page.waitFor("window.__idleMine3d && window.__idleMine3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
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
      console.log(`[idle-mine3d-shots] ${name} ${info.screen}/${info.mode}/${info.theme} depth=${info.depth} ore=${info.ore} q=${info.stats.quality} calls=${info.stats.calls} tris=${info.stats.triangles} modal=${info.modal} ${Math.round(bytes / 1024)}KB`);
    };
    const click = (sel) => page.evaluate(`document.querySelector(${JSON.stringify(sel)})?.click()`);
    const toMenu = async () => {
      await page.evaluate('window.__idleMine3d.menu()');
      await page.waitFor("window.__idleMine3d.snapshot().screen === 'menu'", 12000, 'menu');
      await sleep(600);
    };
    const startPlay = async (mode, theme, fresh = true) => {
      await page.evaluate(`window.__idleMine3d.start(${JSON.stringify(mode)}, ${theme ? JSON.stringify(theme) : 'undefined'}, ${fresh})`);
      await page.waitFor("window.__idleMine3d.snapshot().screen === 'play'", 15000, `play ${mode}/${theme ?? ''}`);
      await sleep(700);
    };
    // 敲矿 + 升级组合拳：先攒矿再买升级，让升级钮出现可买高亮与更高产出
    const pump = async (taps, buys = []) => {
      await page.evaluate(`window.__idleMine3d.tap(${taps})`);
      await sleep(260);
      for (const id of buys) {
        await page.evaluate(`window.__idleMine3d.buy(${JSON.stringify(id)})`);
        await sleep(160);
      }
    };

    // 1) 主菜单三主题
    await capture('01-menu-crystal.png', '主菜单 · 幽蓝水晶洞（默认主题）');
    await page.evaluate("window.__idleMine3d.pickTheme('gold')");
    await sleep(1900);
    await capture('02-menu-gold.png', '主菜单 · 落日金峡谷');
    await page.evaluate("window.__idleMine3d.pickTheme('lava')");
    await sleep(1900);
    await capture('03-menu-lava.png', '主菜单 · 熔岩深井');

    // 2) 模式切换 & 设置弹层
    await page.evaluate("window.__idleMine3d.pickMode('rush')");
    await sleep(700);
    await page.evaluate("window.__idleMine3d.pickTheme('gold')");
    await sleep(1700);
    await capture('04-menu-rush.png', '主菜单 · 矿潮冲刺模式（落日金峡谷）');
    await page.evaluate("window.__idleMine3d.pickMode('daily')");
    await sleep(1900);
    await capture('05-menu-daily.png', '主菜单 · 每日矿脉（今日确定性主题与矿脉加成）');
    await page.evaluate("window.__idleMine3d.pickMode('mine')");
    await sleep(500);
    await click('.im-top-actions [data-act="settings"]');
    await sleep(520);
    await capture('06-settings.png', '设置弹层（语言 / 画质 / 音效 / 触感 / 自动敲矿 / 音量）');
    await click('[data-modal="settings"] [data-act="close-modal"]');
    await sleep(320);

    // 3) 经典放置 · 三主题实拍（水晶 → 金谷 → 熔岩）
    await startPlay('mine', 'crystal', true);
    await capture('07-play-crystal.png', '经典放置 · 幽蓝水晶洞 开局（敲矿前）');
    await pump(24, ['pick']);
    await sleep(160);
    await capture('08-play-crystal-tap.png', '经典放置 · 点击矿脉飘字 / 粒子 / 矿脉回弹 + 升级可买高亮');
    await pump(120, ['miner', 'pick']);
    await sleep(500);
    await capture('390x844-ultra.png', '旗舰 18 主图：放置小矿 · 幽蓝水晶洞（水晶矿脉 / 矿工挥镐 / 矿车 / 灯笼 / Bloom + SMAA）');
    // 暂停弹层
    await page.evaluate('window.__idleMine3d.pause()');
    await sleep(520);
    await capture('09-pause.png', '暂停弹层：继续挖矿 / 重新开始 / 设置 / 退出结算');
    await page.evaluate('window.__idleMine3d.resume()');
    await sleep(420);
    // 结算（放置：收工结算）
    await page.evaluate('window.__idleMine3d.autoFinish(45)');
    await sleep(1300);
    await capture('10-result-mine.png', '经典放置 · 收工结算（层数 / 总矿石 / 暴击 / 最佳纪录）');
    await toMenu();

    await page.evaluate("window.__idleMine3d.start('mine', 'gold', true)");
    await page.waitFor("window.__idleMine3d.snapshot().screen === 'play'", 15000, 'play gold');
    await sleep(800);
    await pump(70, ['miner', 'pick', 'cart']);
    await pump(40, []);
    await sleep(360);
    await capture('11-play-gold.png', '经典放置 · 落日金峡谷（金矿脉 / 矿车 / 木支架 / 矿工）');
    await page.evaluate('window.__idleMine3d.autoFinish(45)');
    await sleep(1100);
    await toMenu();

    await page.evaluate("window.__idleMine3d.start('mine', 'lava', true)");
    await page.waitFor("window.__idleMine3d.snapshot().screen === 'play'", 15000, 'play lava');
    await sleep(800);
    await pump(70, ['miner', 'pick', 'lamp']);
    await pump(40, []);
    await sleep(360);
    await capture('12-play-lava.png', '经典放置 · 熔岩深井（熔岩瀑布壁画 / 炽热矿脉 / 钟乳石）');
    await page.evaluate('window.__idleMine3d.autoFinish(45)');
    await sleep(1100);
    await toMenu();

    // 4) 矿潮冲刺 60 秒
    await page.evaluate("window.__idleMine3d.pickMode('rush')");
    await sleep(700);
    await startPlay('rush', 'gold', true);
    await page.evaluate('window.__idleMine3d.setAuto(true)');
    await page.evaluate("window.__idleMine3d.tap(12); window.__idleMine3d.buy('pick'); window.__idleMine3d.buy('miner');");
    await sleep(1400);
    await capture('13-rush-play.png', '矿潮冲刺 · 60 秒倒计时中段（落日金峡谷，自动敲矿攒矿）');
    await page.evaluate('window.__idleMine3d.setAuto(false)');
    await sleep(160);
    await page.evaluate('window.__idleMine3d.autoFinish(75)');
    await sleep(1400);
    await capture('14-rush-result.png', '矿潮冲刺结算：星级 / 总矿石 / 最佳纪录');
    await toMenu();

    // 5) 每日矿脉 75 秒
    await page.evaluate("window.__idleMine3d.pickMode('daily')");
    await sleep(1600);
    await startPlay('daily', undefined, true);
    await sleep(500);
    await page.evaluate("window.__idleMine3d.tap(10)");
    await sleep(900);
    await capture('15-daily-play.png', '每日矿脉 · 今日主题与矿脉加成（75 秒冲分）');
    await page.evaluate('window.__idleMine3d.autoFinish(85)');
    await sleep(1400);
    await capture('16-daily-result.png', '每日矿脉结算：每日最佳 / 今日星级');
    await toMenu();

    // 6) 离线收益弹层（写入 3 小时前的时间戳后重载）
    await page.evaluate("window.__idleMine3d.start('mine', 'crystal', true)");
    await page.waitFor("window.__idleMine3d.snapshot().screen === 'play'", 15000, 'play offline prep');
    await pump(90, ['miner', 'pick']);
    await sleep(3200);
    const patched = await page.evaluate("(() => { const key = Object.keys(localStorage).find((k) => k.endsWith('idlemine.save.v1')); if (!key) return false; const s = JSON.parse(localStorage.getItem(key)); if (!s || !s.progress) return false; s.lastSeenAt = Date.now() - 3 * 3600 * 1000; localStorage.setItem(key, JSON.stringify(s)); return true; })()");
    console.log('[idle-mine3d-shots] offline prep patched=' + patched);
    if (patched) {
      await page.evaluate("(() => { const real = Date.now(); Date.now = () => real - 3 * 3600 * 1000; })()");
      await page.s('Page.reload', {}, undefined, 60000);
      await page.waitFor("window.__idleMine3d && window.__idleMine3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'reload ready');
      await sleep(1200);
      await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
      await sleep(240);
      const offlineOpen = await page.evaluate("(() => { const el = document.querySelector('.im-modal[data-modal=\"offline\"]'); return !!el && !el.hidden; })()");
      console.log('[idle-mine3d-shots] offline modal open=' + offlineOpen);
      if (offlineOpen) {
        await capture('17-offline.png', '离线收益弹层：「离开期间矿工与矿车持续挖矿」+ 矿石数量 / 领取按钮');
        await click('[data-modal="offline"] [data-act="claim-offline"]');
        await sleep(650);
        await capture('18-offline-claimed.png', '离线收益领取后：矿石入账 + Toast 提示');
      }
      await toMenu();
    }

    // 7) 多视口
    const vps = [
      { name: '19-landscape-menu.png', w: 844, h: 390, label: '横屏手机 844×390 主菜单（左品牌+模式，右记录+主题，两列网格）', theme: 'gold', play: false },
      { name: '20-landscape-play.png', w: 844, h: 390, label: '横屏手机 844×390 游玩（幽蓝水晶洞，横向一字 HUD + 四列升级坞）', theme: 'crystal', play: true },
      { name: '21-tablet-menu.png', w: 1024, h: 768, label: '平板 1024×768 主菜单（幽蓝水晶洞）', theme: 'crystal', play: false },
      { name: '22-tablet-play.png', w: 1024, h: 768, label: '平板 1024×768 游玩（落日金峡谷）', theme: 'gold', play: true },
      { name: '23-small-menu.png', w: 320, h: 568, label: '小屏手机 320×568 主菜单（熔岩深井）', theme: 'lava', play: false },
      { name: '24-small-play.png', w: 320, h: 568, label: '小屏手机 320×568 游玩（熔岩深井）', theme: 'lava', play: true },
      { name: '25-ipad-pro-play.png', w: 1024, h: 1366, label: '平板竖屏 1024×1366 游玩（幽蓝水晶洞）', theme: 'crystal', play: true },
    ];
    for (const vp of vps) {
      await toMenu();
      await page.setMetrics(vp.w, vp.h, vp.w >= 1000 ? 1.5 : 2, true);
      await page.evaluate("window.dispatchEvent(new Event('resize'))");
      await sleep(480);
      if (vp.play) {
        await startPlay('mine', vp.theme, true);
        await pump(60, ['miner', 'pick']);
        await sleep(420);
      } else {
        await page.evaluate("window.__idleMine3d.pickMode('mine')");
        await page.evaluate(`window.__idleMine3d.pickTheme(${JSON.stringify(vp.theme)})`);
        await sleep(1800);
      }
      await capture(vp.name, vp.label, { w: vp.w, h: vp.h, dpr: vp.w >= 1000 ? 1.5 : 2 });
    }

    const metrics = { suite: 'idle-mine3d-shots', generatedAt: new Date().toISOString(), appVersion, stamp, shots: results, errors: await page.evalJson('window.__idleMine3d.errors') };
    writeFileSync(join(outDir, 'metrics.json'), `${JSON.stringify(metrics, null, 2)}\n`, 'utf8');
    console.log(`[idle-mine3d-shots] PASS ${results.length} shots → docs/shots/idle-mine3d/ (errors=${metrics.errors.length})`);
    if (metrics.errors.length > 0) {
      console.log(JSON.stringify(metrics.errors));
      process.exitCode = 1;
    }
  } finally {
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[idle-mine3d-shots] FATAL', error?.stack ?? error);
  process.exit(2);
});
