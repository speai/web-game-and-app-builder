#!/usr/bin/env node
// 0.28.0 旗舰 20 rogue3d（迷你肉鸽 / Rogue Cubes）截图矩阵（npm run shots:rogue3d）
// 产出：docs/shots/rogue3d/*.png（26 张，其中 390x844-ultra.png 为旗舰登记表主图）+ metrics.json。
// 用法：node scripts/rogue3d-shots.mjs [--no-build]

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const appDir = join(root, 'apps', 'rogue3d');
const distDir = join(appDir, 'dist');
const outDir = join(root, 'docs', 'shots', 'rogue3d');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const INFO_EXPR = `(() => {
  const H = window.__rogue3d; const app = document.getElementById('app');
  const s = H.snapshot(); const st = s.stage || {}; const w = s.world || {};
  return { screen: s.screen, phase: s.phase, appPhase: app.dataset.phase, mode: s.mode, theme: s.theme, floor: s.floor, score: s.score, kills: s.kills, hp: s.hp, maxHp: s.maxHp, gamePhase: s.gamePhase, modal: s.modal ?? null, blessings: (s.blessings || []).length, builds: (s.builds || []).length, choices: (s.blessingChoices || []).length, auto: s.auto, stats: { calls: st.calls, triangles: st.triangles, textures: st.textures, geometries: st.geometries, quality: st.quality, dpr: st.dpr, postfx: st.postfx }, world: { roomReady: w.roomReady, props: (w.props || []).length, entities: (w.entities || []).length, enemies: (w.enemies || []).length }, result: s.result, errors: H.errors.length };
})()`;

async function main() {
  if (!noBuild) {
    console.log('[rogue3d-shots] vite build apps/rogue3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  if (!existsSync(join(distDir, 'index.html'))) throw new Error('缺少 apps/rogue3d/dist');
  mkdirSync(outDir, { recursive: true });

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-rogue-shots-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?capture=1&governor=0&nosw=1`);
    await page.waitFor("window.__rogue3d && window.__rogue3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'boot ready');
    await sleep(2200);
    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(200);

    const results = [];
    const capture = async (name, label, extra = {}) => {
      const file = join(outDir, name);
      await page.screenshot(file);
      const info = await page.evalJson(INFO_EXPR);
      const bytes = statSync(file).size;
      results.push({ file: name, label, viewport: `${extra.w ?? 390}×${extra.h ?? 844} @${extra.dpr ?? 2}`, info, bytes });
      console.log(`[rogue3d-shots] ${name} ${info.screen}/${info.mode}/${info.theme} f=${info.floor} ${info.gamePhase ?? ''} score=${info.score} kills=${info.kills} q=${info.stats.quality} calls=${info.stats.calls} tris=${info.stats.triangles} modal=${info.modal} ${Math.round(bytes / 1024)}KB`);
    };
    const click = (sel) => page.evaluate(`document.querySelector(${JSON.stringify(sel)})?.click()`);
    const toMenu = async () => {
      await page.evaluate('window.__rogue3d.menu()');
      await page.waitFor("window.__rogue3d.snapshot().phase === 'menu'", 12000, 'menu');
      await sleep(700);
    };
    const pickTheme = async (th, wait = 900) => {
      await page.evaluate(`window.__rogue3d.pickTheme(${JSON.stringify(th)})`);
      await sleep(wait);
    };
    const pickMode = async (m, wait = 700) => {
      await page.evaluate(`window.__rogue3d.pickMode(${JSON.stringify(m)})`);
      await sleep(wait);
    };
    const startPlay = async (mode, th, wait = 900) => {
      await page.evaluate(`window.__rogue3d.start(${JSON.stringify(mode)}, ${th ? JSON.stringify(th) : 'undefined'})`);
      await page.waitFor("window.__rogue3d.snapshot().phase === 'playing'", 15000, `play ${mode}/${th ?? ''}`);
      await sleep(wait);
    };
    const step = async (n) => {
      await page.evaluate(`window.__rogue3d.autoStep(${n})`, { awaitPromise: true, timeoutMs: 90000 });
      await sleep(450);
    };
    const stepUntil = async (pred, maxSteps = 80) => {
      for (let i = 0; i < maxSteps; i += 1) {
        const done = await page.evaluate(`(() => { const s = window.__rogue3d.snapshot(); return !!(${pred}); })()`);
        if (done) return true;
        await page.evaluate('window.__rogue3d.autoStep(1)', { awaitPromise: true, timeoutMs: 60000 });
        await sleep(180);
      }
      return false;
    };
    const finishRun = async (wait = 1500) => {
      await page.evaluate('window.__rogue3d.autoFinish(8000)');
      await page.waitFor("window.__rogue3d.snapshot().phase === 'result'", 9000, 'result');
      await sleep(wait);
    };

    // 1) 主菜单三主题
    await capture('01-menu-dungeon.png', '主菜单 · 沉眠地牢（默认主题：火光与紫蓝传送门的方块地牢 3D 房间）');
    await pickTheme('ice');
    await capture('02-menu-ice.png', '主菜单 · 霜晶冰窖（冷青冰晶与霜雾的冰窖 3D 房间）');
    await pickTheme('library');
    await capture('03-menu-library.png', '主菜单 · 秘典图书馆（暖金烛光与悬浮魔法书的图书馆 3D 房间）');

    // 2) 模式切换 & 设置弹层
    await pickTheme('dungeon');
    await pickMode('endless');
    await capture('04-menu-endless.png', '主菜单 · 无尽模式（无尽冲层规则与最高记录）');
    await pickMode('daily', 1300);
    await capture('05-menu-daily.png', '主菜单 · 每日挑战（今日固定主题、固定种子与 ×1.2 倍分）');
    await pickMode('adventure', 500);
    await click('.rg-menu-foot [data-act="settings"]');
    await sleep(520);
    await capture('06-settings.png', '设置弹层（语言 / 画质 / 音效 / 触感 / 自动战斗 / 提示 / 音量）');
    await click('[data-modal="settings"] [data-act="close-modal"]');
    await sleep(320);

    // 3) 冒险模式 · 沉眠地牢
    await startPlay('adventure', 'dungeon');
    await capture('07-play-dungeon.png', '冒险模式 · 沉眠地牢 第 1 层开局（自动普攻 · 回合走位 · 星爆 / 回旋 / 圣盾）');
    await step(10);
    await capture('08-play-dungeon-progress.png', '冒险模式 · 沉眠地牢 推进（击杀与祝福积累，HUD 同步血量 / 得分 / 祝福 chip）');
    await page.evaluate('window.__rogue3d.setBlessingPreview(true)');
    const gotBless1 = await stepUntil("s.gamePhase === 'blessing'", 40);
    await sleep(520);
    if (gotBless1) await capture('09-blessing-choice.png', '祝福三选一（星爆 / 回旋 / 圣盾流派卡，含新 Build 激活提示）');
    if (gotBless1) {
      await page.evaluate("document.querySelector('.rg-bless-card')?.click()");
      await sleep(700);
    } else {
      await step(1);
    }
    await page.evaluate('window.__rogue3d.setBlessingPreview(false)');
    await capture('10-play-dungeon-build.png', '冒险模式 · 沉眠地牢 选完祝福继续深入（Build 与祝福生效）');
    await page.evaluate('window.__rogue3d.pause()');
    await sleep(520);
    await capture('11-pause.png', '暂停弹层（继续 / 重新开始 / 设置 / 退出）');
    await page.evaluate('window.__rogue3d.resume()');
    await sleep(420);
    await finishRun(1500);
    await capture('12-result-adventure.png', '冒险模式结算：十层通关 / 三星 / 最佳纪录 / 激活 Build 与祝福');
    await toMenu();

    // 4) 冒险模式 · 霜晶冰窖（主图）
    await startPlay('adventure', 'ice');
    await capture('13-play-ice.png', '冒险模式 · 霜晶冰窖 开局（冰砖地牢与冰晶暖光）');
    const gotBless2 = await stepUntil("s.gamePhase === 'blessing' || s.floor >= 4", 40);
    await step(1);
    await sleep(500);
    await capture('390x844-ultra.png', '旗舰 20 主图：迷你肉鸽 · 霜晶冰窖（回合推进 + 伤害飘字 + 护盾 / 技能特效，SSAO / Bloom / SMAA）');
    void gotBless2;
    await finishRun(1500);
    await capture('14-result-ice.png', '冒险模式 · 霜晶冰窖 结算（三主题独立最高分与通关记录）');
    await toMenu();

    // 5) 冒险模式 · 秘典图书馆
    await startPlay('adventure', 'library');
    await step(14);
    await capture('15-play-library.png', '冒险模式 · 秘典图书馆 推进（书架墙、烛火与炼金坩埚，祝福 Build 战斗）');
    await finishRun(1500);
    await capture('16-result-library.png', '冒险模式 · 秘典图书馆 结算');
    await toMenu();

    // 6) 每日挑战
    await pickMode('daily', 1300);
    await startPlay('daily', undefined, 900);
    await step(12);
    await capture('17-daily-play.png', '每日挑战 · 今日固定主题与种子 ×1.2 倍分（回合推进）');
    await finishRun(1500);
    await capture('18-daily-result.png', '每日挑战结算：今日最佳与每日星级');
    await toMenu();

    // 7) 多视口
    const vps = [
      { name: '19-landscape-menu.png', w: 844, h: 390, label: '横屏手机 844×390 主菜单（左侧卡片，右侧完整 3D 地牢房间）', theme: 'dungeon', mode: 'adventure', play: false },
      { name: '20-landscape-play.png', w: 844, h: 390, label: '横屏手机 844×390 游玩（左侧状态，右侧方向键与技能拇指区）', theme: 'library', mode: 'adventure', play: true },
      { name: '21-tablet-menu.png', w: 1024, h: 768, label: '平板 1024×768 主菜单（霜晶冰窖）', theme: 'ice', mode: 'adventure', play: false },
      { name: '22-tablet-play.png', w: 1024, h: 768, label: '平板 1024×768 游玩（霜晶冰窖）', theme: 'ice', mode: 'adventure', play: true },
      { name: '23-small-menu.png', w: 320, h: 568, label: '小屏手机 320×568 主菜单（沉眠地牢）', theme: 'dungeon', mode: 'adventure', play: false },
      { name: '24-small-play.png', w: 320, h: 568, label: '小屏手机 320×568 游玩（秘典图书馆）', theme: 'library', mode: 'adventure', play: true },
      { name: '25-ipad-pro-play.png', w: 1024, h: 1366, label: '平板竖屏 1024×1366 游玩（沉眠地牢）', theme: 'dungeon', mode: 'adventure', play: true },
    ];
    for (const vp of vps) {
      await toMenu();
      const dpr = vp.w >= 1000 ? 1.5 : 2;
      await page.setMetrics(vp.w, vp.h, dpr, true);
      await page.evaluate("window.dispatchEvent(new Event('resize'))");
      await sleep(520);
      if (vp.play) {
        await startPlay(vp.mode, vp.theme);
        await step(12);
        await sleep(360);
      } else {
        await pickMode(vp.mode, 300);
        await pickTheme(vp.theme);
      }
      await capture(vp.name, vp.label, { w: vp.w, h: vp.h, dpr });
    }

    const metrics = { suite: 'rogue3d-shots', generatedAt: new Date().toISOString(), appVersion, stamp, shots: results, errors: await page.evalJson('window.__rogue3d.errors') };
    writeFileSync(join(outDir, 'metrics.json'), `${JSON.stringify(metrics, null, 2)}\n`, 'utf8');
    console.log(`[rogue3d-shots] PASS ${results.length} shots → docs/shots/rogue3d/ (errors=${metrics.errors.length})`);
    if (metrics.errors.length > 0) {
      console.log(JSON.stringify(metrics.errors));
      process.exitCode = 1;
    }
  } finally {
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[rogue3d-shots] FATAL', error?.stack ?? error);
  process.exit(2);
});
