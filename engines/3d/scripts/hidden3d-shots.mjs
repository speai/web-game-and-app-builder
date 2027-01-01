#!/usr/bin/env node
// 0.27.0 旗舰 19 hidden3d（找物房间 / Find It 3D）截图矩阵（npm run shots:hidden3d）
// 产出：docs/shots/hidden3d/*.png（26 张，其中 390x844-ultra.png 为旗舰登记表主图）+ metrics.json。
// 用法：node scripts/hidden3d-shots.mjs [--no-build]

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const appDir = join(root, 'apps', 'hidden3d');
const distDir = join(appDir, 'dist');
const outDir = join(root, 'docs', 'shots', 'hidden3d');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const INFO_EXPR = `(() => {
  const H = window.__hidden3d; const app = document.getElementById('app');
  const s = H.snapshot(); const st = s.stats || {}; const sg = s.stage || {};
  return { screen: s.screen, phase: s.phase, appPhase: app.dataset.phase, mode: s.mode, scene: s.scene, found: s.found, total: s.total, score: s.score, combo: s.combo, maxCombo: s.maxCombo, timeLeft: Math.round(s.timeLeft), hintsLeft: s.hintsLeft, magnifier: s.magnifier, modal: s.modal ?? null, stats: { calls: st.calls, triangles: st.triangles, textures: st.textures, geometries: st.geometries, props: st.props, lights: st.lights, quality: st.quality, dpr: st.dpr, postfx: st.postfx }, stage: { quality: sg.quality, dpr: sg.dpr, postfx: sg.postfx, flags: sg.flags ?? null }, world: { instances: s.world?.instances, furniture: s.world?.furniture, allTargetsPresent: s.world?.allTargetsPresent, markers: (s.world?.markers ?? []).length }, result: s.result, errors: H.errors.length };
})()`;

async function main() {
  if (!noBuild) {
    console.log('[hidden3d-shots] vite build apps/hidden3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/hidden3d/dist');
  mkdirSync(outDir, { recursive: true });

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-hidden-shots-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?capture=1&governor=0&nosw=1`);
    await page.waitFor("window.__hidden3d && window.__hidden3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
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
      console.log(`[hidden3d-shots] ${name} ${info.screen}/${info.mode}/${info.scene} found=${info.found}/${info.total} score=${info.score} q=${info.stats.quality} calls=${info.stats.calls} tris=${info.stats.triangles} modal=${info.modal} ${Math.round(bytes / 1024)}KB`);
    };
    const click = (sel) => page.evaluate(`document.querySelector(${JSON.stringify(sel)})?.click()`);
    const toMenu = async () => {
      await page.evaluate('window.__hidden3d.menu()');
      await page.waitFor("window.__hidden3d.snapshot().phase === 'menu'", 12000, 'menu');
      await sleep(650);
    };
    const pickScene = async (sc, wait = 1900) => {
      await page.evaluate(`window.__hidden3d.pickScene(${JSON.stringify(sc)})`);
      await sleep(wait);
    };
    const pickMode = async (m, wait = 700) => {
      await page.evaluate(`window.__hidden3d.pickMode(${JSON.stringify(m)})`);
      await sleep(wait);
    };
    const startPlay = async (mode, sc, wait = 800) => {
      await page.evaluate(`window.__hidden3d.start(${JSON.stringify(mode)}, ${sc ? JSON.stringify(sc) : 'undefined'})`);
      await page.waitFor("window.__hidden3d.snapshot().phase === 'playing'", 15000, `play ${mode}/${sc ?? ''}`);
      await sleep(wait);
    };
    const findSome = async (n, gap = 620) => {
      for (let i = 0; i < n; i += 1) {
        const id = await page.evaluate("(window.__hidden3d.snapshot().targets || []).find((t) => !t.found)?.id ?? ''");
        if (!id) break;
        await page.evaluate(`window.__hidden3d.find(${JSON.stringify(id)})`);
        await sleep(gap);
      }
    };
    const finishRun = async (wait = 1500) => {
      await page.evaluate('window.__hidden3d.autoFind(30)');
      await page.waitFor("window.__hidden3d.snapshot().phase === 'result'", 9000, 'result');
      await sleep(wait);
    };

    // 1) 主菜单三场景
    await capture('01-menu-attic.png', '主菜单 · 魔法阁楼（默认场景：月光魔法阁楼 3D 房间）');
    await pickScene('toys');
    await capture('02-menu-toys.png', '主菜单 · 玩具店（暖金橱窗玩具店 3D 房间）');
    await pickScene('sub');
    await capture('03-menu-sub.png', '主菜单 · 海底舱（青蓝深海观察舱 3D 房间）');

    // 2) 模式切换 & 设置弹层
    await pickScene('toys');
    await pickMode('zen');
    await capture('04-menu-zen.png', '主菜单 · 悠闲找物模式（玩具店，10 件不限时）');
    await pickMode('daily', 1900);
    await capture('05-menu-daily.png', '主菜单 · 每日清单（今日确定性场景锁定与每日 75 秒 ×1.2 倍分）');
    await pickMode('timed', 500);
    await click('.hd-top-actions [data-act="settings"]');
    await sleep(520);
    await capture('06-settings.png', '设置弹层（语言 / 画质 / 音效 / 触感 / 辅助寻物 / 放大镜 / 音量）');
    await click('[data-modal="settings"] [data-act="close-modal"]');
    await sleep(320);

    // 3) 限时寻物 · 魔法阁楼
    await startPlay('timed', 'attic');
    await capture('07-play-attic.png', '限时寻物 · 魔法阁楼 开局（90 秒 · 7 件清单）');
    await click('.hd-side-actions [data-act="hint"]');
    await sleep(520);
    await capture('08-play-attic-hint.png', '限时寻物 · 点击提示钮：目标物品光柱与 HUD 提示冷却');
    await click('.hd-side-actions [data-hud-mag]');
    await sleep(760);
    await capture('09-play-attic-magnifier.png', '限时寻物 · 放大镜近景（靠近房间便于辨认小物件）');
    await click('.hd-side-actions [data-hud-mag]');
    await sleep(520);
    await findSome(3);
    await capture('390x844-ultra.png', '旗舰 19 主图：找物房间 · 魔法阁楼（限时寻物找到 3 件：金色标记 + 飘分 + 已找 chip 高亮 + SSAO/Bloom/SMAA）');
    await page.evaluate('window.__hidden3d.pause()');
    await sleep(520);
    await capture('10-pause.png', '暂停弹层：继续找物 / 重新开始 / 设置 / 退出');
    await page.evaluate('window.__hidden3d.resume()');
    await sleep(420);
    await finishRun(1400);
    await capture('11-result-timed.png', '限时寻物结算：7/7 全部找到 / 星级 / 得分与最高连击');
    await toMenu();

    // 4) 悠闲找物 · 玩具店
    await startPlay('zen', 'toys');
    await capture('12-play-toys.png', '悠闲找物 · 玩具店 开局（暖金橱窗 · 10 件宝贝不限时）');
    await findSome(4);
    await capture('13-play-toys-found.png', '悠闲找物 · 玩具店 找到 4 件（金色标记常亮 + 清单 chip 高亮）');
    await finishRun(1400);
    await capture('14-result-zen.png', '悠闲找物结算：10/10 全部找到 / 星级与得分');
    await toMenu();

    // 5) 限时寻物 · 海底舱
    await startPlay('timed', 'sub');
    await capture('15-play-sub.png', '限时寻物 · 海底舱 开局（青蓝深海 · 黄铜舷窗观察舱）');
    await findSome(3);
    await capture('16-play-sub-found.png', '限时寻物 · 海底舱 找到 3 件（金色标记 + 飘分）');
    await finishRun(1400);
    await toMenu();

    // 6) 每日清单
    await pickMode('daily', 1900);
    await startPlay('daily', undefined, 900);
    await findSome(2);
    await capture('17-daily-play.png', '每日清单 · 今日场景 75 秒 ×1.2 倍分（找到 2 件）');
    await finishRun(1400);
    await capture('18-daily-result.png', '每日清单结算：每日最佳 / 今日星级');
    await toMenu();

    // 7) 多视口
    const vps = [
      { name: '19-landscape-menu.png', w: 844, h: 390, label: '横屏手机 844×390 主菜单（左 3D 房间，右记录+场景+模式）', scene: 'toys', mode: 'timed', play: false },
      { name: '20-landscape-play.png', w: 844, h: 390, label: '横屏手机 844×390 游玩（魔法阁楼，右侧提示/放大镜拇指区）', scene: 'attic', mode: 'timed', play: true },
      { name: '21-tablet-menu.png', w: 1024, h: 768, label: '平板 1024×768 主菜单（海底舱）', scene: 'sub', mode: 'timed', play: false },
      { name: '22-tablet-play.png', w: 1024, h: 768, label: '平板 1024×768 游玩（海底舱）', scene: 'sub', mode: 'timed', play: true },
      { name: '23-small-menu.png', w: 320, h: 568, label: '小屏手机 320×568 主菜单（玩具店）', scene: 'toys', mode: 'timed', play: false },
      { name: '24-small-play.png', w: 320, h: 568, label: '小屏手机 320×568 游玩（魔法阁楼）', scene: 'attic', mode: 'timed', play: true },
      { name: '25-ipad-pro-play.png', w: 1024, h: 1366, label: '平板竖屏 1024×1366 游玩（海底舱）', scene: 'sub', mode: 'timed', play: true },
    ];
    for (const vp of vps) {
      await toMenu();
      const dpr = vp.w >= 1000 ? 1.5 : 2;
      await page.setMetrics(vp.w, vp.h, dpr, true);
      await page.evaluate("window.dispatchEvent(new Event('resize'))");
      await sleep(480);
      if (vp.play) {
        await startPlay(vp.mode, vp.scene);
        await findSome(2, 520);
        await sleep(360);
      } else {
        await pickMode(vp.mode, 400);
        await pickScene(vp.scene);
      }
      await capture(vp.name, vp.label, { w: vp.w, h: vp.h, dpr });
    }

    const metrics = { suite: 'hidden3d-shots', generatedAt: new Date().toISOString(), appVersion, stamp, shots: results, errors: await page.evalJson('window.__hidden3d.errors') };
    writeFileSync(join(outDir, 'metrics.json'), `${JSON.stringify(metrics, null, 2)}\n`, 'utf8');
    console.log(`[hidden3d-shots] PASS ${results.length} shots → docs/shots/hidden3d/ (errors=${metrics.errors.length})`);
    if (metrics.errors.length > 0) {
      console.log(JSON.stringify(metrics.errors));
      process.exitCode = 1;
    }
  } finally {
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[hidden3d-shots] FATAL', error?.stack ?? error);
  process.exit(2);
});
