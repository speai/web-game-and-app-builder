#!/usr/bin/env node
// 0.18.0 旗舰 10 bowling（保龄球道 / Strike Lane 3D）PWA 离线实测（npm run smoke:bowling:pwa）
// 走真实用户路径（不带 ?probe=1 / ?nosw=1）：
//   1) 构建 apps/bowling → 静态服务 dist → 无头 Edge 390×844@2 打开首页
//   2) 等待 Service Worker 注册成功（dataset.sw=1）并接管页面（controller 非空）
//   3) 检查 Cache Storage：缓存名 bowling-v<ver>、条目数 ≥ 39（sw-assets.json 全部预缓存）、关键文件在缓存内
//   4) 切离线 → reload → 仍能启动 3D 球馆、真实点击模式卡开局、suggestThrow 掷球击倒 8 瓶、结算、零报错 + 截图
//   5) 恢复联网 → 报告 docs/probes/<date>-bowling-pwa.json
// 用法：node scripts/smoke-bowling-pwa.mjs [--no-build] [--timeout-ms=180000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 180000;
const appDir = join(root, 'apps', 'bowling');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[bowling-pwa] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[bowling-pwa] vite build apps/bowling …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  for (const f of ['index.html', 'sw.js', 'sw-assets.json', 'manifest.webmanifest']) {
    if (!existsSync(join(distDir, f))) throw new Error(`dist 缺少 ${f}`);
  }
  const swSource = readFileSync(join(distDir, 'sw.js'), 'utf8');
  const swVersion = swSource.match(/const VERSION = '([^']+)'/)?.[1] ?? null;
  const swAssets = JSON.parse(readFileSync(join(distDir, 'sw-assets.json'), 'utf8'));
  const assetList = Array.isArray(swAssets) ? swAssets : (swAssets.assets ?? swAssets.files ?? Object.keys(swAssets));
  add('dist', 'sw.js VERSION 与版本一致（bowling-v<ver>）', swVersion === `bowling-v${appVersion}`, `swVersion=${swVersion}`);
  add(
    'dist',
    'sw-assets.json 非空且含关键资产（8 GLB / 3 BGM + 16 SFX / 6 贴图 / 2 启动屏 / 4 图标）',
    assetList.length >= 39 &&
      assetList.some((a) => /lane\.glb$/.test(String(a))) &&
      assetList.some((a) => /env-wood\.glb$/.test(String(a))) &&
      assetList.some((a) => /bgm-neon-strike\.mp3$/.test(String(a))) &&
      assetList.some((a) => /tex-bowling-lane-wood\.jpg$/.test(String(a))) &&
      assetList.some((a) => /sfx-ui-tap\.mp3$/.test(String(a))) &&
      assetList.some((a) => /splash-portrait\.webp$/.test(String(a))),
    `entries=${assetList.length}`,
  );

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-bowling-pwa-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[bowling-pwa] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?governor=0`);
    await page.waitFor('window.__bowling && window.__bowling.ready === true && document.getElementById("app")?.dataset.ready === "1"', 60000, 'app ready online');
    await page.waitFor("document.getElementById('app')?.dataset.sw === '1'", 15000, 'sw registered');
    await page.waitFor("document.getElementById('app')?.dataset.manifestOk === '1'", 8000, 'manifest ok').catch(() => undefined);
    await sleep(900);

    const online = await page.evalJson(`(async () => {
      const app = document.getElementById('app');
      const reg = await navigator.serviceWorker.ready;
      const keys = await caches.keys();
      const key = keys.find((k) => k.startsWith('bowling-')) ?? keys[0] ?? null;
      let count = 0; const probe = {};
      if (key) {
        const cache = await caches.open(key);
        const reqs = await cache.keys();
        count = reqs.length;
        for (const tail of ['icons/icon-192.png', 'assets/models/lane.glb', 'assets/models/env-wood.glb', 'assets/audio/bgm-neon-strike.mp3', 'assets/textures/tex-bowling-lane-wood.jpg', 'assets/audio/sfx-ui-tap.mp3']) {
          probe[tail] = reqs.some((r) => r.url.endsWith('/' + tail));
        }
      }
      const info = window.__bowling.renderInfo();
      return { sw: app.dataset.sw, manifestOk: app.dataset.manifestOk, controller: !!navigator.serviceWorker.controller, active: !!reg.active, scope: reg.scope, keys, key, count, probe, phase: app.dataset.phase, stats: info.stats, scene: info.scene, vfit: app.dataset.vfit, errors: [...window.__bowling.errors] };
    })()`, { awaitPromise: true });
    add('sw', 'Service Worker 注册成功并接管页面', online.sw === '1' && online.active && online.controller, JSON.stringify({ active: online.active, controller: online.controller, scope: online.scope }));
    add('sw', 'Cache Storage 预缓存完整（缓存名 bowling-v<ver>、条目 ≥ 39、关键资产在缓存内）', online.key === `bowling-v${appVersion}` && online.count >= 39 && Object.values(online.probe).every(Boolean), JSON.stringify({ key: online.key, count: online.count, probe: online.probe }));
    add('sw', 'manifest 自检通过（dataset.manifestOk=1）', online.manifestOk === '1', `manifestOk=${online.manifestOk}`);
    add(
      'online',
      '联网首开主菜单正常（霓虹球馆 / 10 瓶就位 / 球道贴图加载 / 取景 ok）、零应用错误',
      online.phase === 'menu' && online.scene?.theme === 'neon' && online.scene?.pinsStanding === 10 && online.scene?.laneTexture === 'tex-bowling-lane-neon.jpg' && online.stats?.triangles > 15000 && online.vfit === 'ok' && online.errors.length === 0,
      `tris=${online.stats?.triangles} calls=${online.stats?.calls} lane=${online.scene?.laneTexture} vfit=${online.vfit} errors=${online.errors.length}`,
    );

    // 切离线 → reload
    await page.s('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await sleep(250);
    const tReload = Date.now();
    await page.s('Page.reload', {}, undefined, 60000);
    await page.waitFor('window.__bowling && window.__bowling.ready === true && document.getElementById("app")?.dataset.phase === "menu"', 45000, 'offline reload ready');
    const offlineLoadMs = Date.now() - tReload;
    await sleep(800);
    const off0 = await page.evalJson(`(() => { const H = window.__bowling; const info = H.renderInfo(); const app = document.getElementById('app'); return { phase: app.dataset.phase, controller: !!navigator.serviceWorker.controller, errors: [...H.errors], stats: info.stats, scene: info.scene, vfit: app.dataset.vfit, leak: /\\b(menu|hud|pause|result|settings|howto|toast|popup|boot|mode|theme|btn|sheet|spin|countdown|aim|live)\\.[a-zA-Z]+/.test(document.body.innerText) }; })()`);
    add('offline', '断网 reload：Service Worker 接管下仍能启动（主菜单就绪、3D 球馆取景 ok、无 i18n 泄漏）', off0.phase === 'menu' && off0.controller === true && off0.stats?.triangles > 15000 && off0.errors.length === 0 && !off0.leak && off0.vfit === 'ok', `loadMs=${offlineLoadMs} tris=${off0.stats?.triangles} calls=${off0.stats?.calls} controller=${off0.controller} vfit=${off0.vfit} leak=${off0.leak}`);
    await page.screenshot(join(probesDir, `${stamp}-bowling-pwa-offline-menu.png`));

    // 离线开局：真实点击模式卡 → 跳过倒计时 → 瞄准引导 → suggestThrow 掷球击倒 8 瓶 → 结算
    await page.evaluate("window.__bowling.setQuality('ultra')");
    await sleep(420);
    await page.evaluate("document.querySelector('.bl-menu [data-action=\"start\"][data-mode=\"classic\"]')?.click()");
    await page.waitFor("['countdown','playing'].includes(document.getElementById('app').dataset.phase)", 6000, 'offline countdown/playing');
    await page.evaluate('window.__bowling.skipCountdown()');
    await page.waitFor("(() => { const s = window.__bowling.getState(); return !!s && s.phase === 'playing' && s.mode === 'classic'; })()", 8000, 'classic playing');
    await sleep(320);
    const dots = await page.evaluate('window.__bowling.aimTo(0.012, 0.64, -1)');
    await page.screenshot(join(probesDir, `${stamp}-bowling-pwa-offline-aim.png`));
    const sol = await page.evalJson('window.__bowling.suggestAndThrow()');
    let settled = false;
    for (let i = 0; i < 80; i += 1) {
      await sleep(200);
      const s = await page.evalJson('(() => { const s = window.__bowling.getState(); return s ? { phase: s.phase, ball: s.ball.phase, down: s.pins.filter((p) => p.down).length, rolls: s.rolls.slice() } : null; })()');
      // 全中 / 补中后一局结束，内核会立即把球瓶复位成新的一架（down 归 0），所以以本球 rolls 记录判定击倒数
      if (s && s.phase === 'playing' && s.ball === 'ready' && s.rolls.length >= 1) { settled = true; break; }
    }
    await sleep(240);
    const mid = await page.evalJson('(() => { const H = window.__bowling; const s = H.getState(); const ri = H.renderInfo(); return { down: s.pins.filter((p) => p.down).length, rolls: s.rolls.slice(), lastRoll: s.rolls.length ? s.rolls[s.rolls.length - 1] : null, ball: s.ball.phase, frame: s.frame, ballInFrame: s.ballInFrame, frameReport: ri.frame, scene: ri.scene, lens: { model: ri.scene.laneTexture }, theme: ri.scene.theme }; })()');
    await page.screenshot(join(probesDir, `${stamp}-bowling-pwa-offline-after-roll.png`));

    // 结算：调用 forceFinish('quit') 直达结算面板（本局数据来自真实掷球）
    const res = await page.evalJson("window.__bowling.forceFinish('quit')");
    await page.waitFor("document.getElementById('sheet-result')?.hidden === false", 5000, 'result sheet');
    await sleep(480);
    await page.screenshot(join(probesDir, `${stamp}-bowling-pwa-offline-result.png`));
    const final = await page.evalJson('(() => { const H = window.__bowling; const app = document.getElementById("app"); const ri = H.renderInfo(); return { errors: [...H.errors], quality: app.dataset.quality, vfit: app.dataset.vfit, frameOk: ri.frame?.ok === true, stats: ri.stats, bests: H.bests(), audio: H.audioState(), sheetOpen: document.getElementById("sheet-result").hidden === false }; })()');
    add('offline', '断网游玩：真实点模式卡开局 → 瞄准引导（≥12 点）→ suggestThrow 掷球并落定（实际倒瓶数 = 预测瓶数 ≥7，全中 10 瓶即满分）', dots >= 12 && settled === true && mid.lastRoll >= 7 && mid.lastRoll === sol?.pins, `dots=${dots} solPins=${sol?.pins} lastRoll=${mid.lastRoll} downNow=${mid.down} rolls=${JSON.stringify(mid.rolls)}`);
    add('offline', '离线游玩 ultra 后处理生效、draw calls ≤ 320 且取景 ok（结算态 frame.ok）', final.quality === 'ultra' && final.stats?.calls <= 320 && final.vfit === 'ok' && final.frameOk === true, `quality=${final.quality} calls=${final.stats?.calls} tris=${final.stats?.triangles} vfit=${final.vfit} frameOk=${final.frameOk}`);
    add('offline', '结算面板与数据正常（reason=quit / 数据字段完整 / 本局最高分已写入）', res?.reason === 'quit' && res?.mode === 'classic' && typeof res?.score === 'number' && final.sheetOpen === true && final.bests?.classic?.score >= res?.score && final.bests?.classic?.plays >= 1, `res=${JSON.stringify({ score: res?.score, stars: res?.stars, balls: res?.balls, pins: res?.pins, accuracy: res?.accuracy })} best=${final.bests?.classic?.score} plays=${final.bests?.classic?.plays}`);
    add('offline', '离线全程零应用错误', final.errors.length === 0 && page.exceptions.length === 0, JSON.stringify({ appErrors: final.errors, exceptions: page.exceptions.slice(0, 2) }));
    const realResourceErrors = page.loadingFailed.filter((e) => !/ERR_INTERNET_DISCONNECTED|ERR_NETWORK|ERR_FAILED/.test(e));
    add('runtime', '零未捕获异常 / 零 console error / 零资源加载失败（离线预期内网络错误除外）', page.consoleErrors.length === 0 && realResourceErrors.length === 0 && page.logErrors.length === 0, JSON.stringify({ consoleErrors: page.consoleErrors.slice(0, 2), loadingFailed: page.loadingFailed.slice(0, 2), logErrors: page.logErrors.slice(0, 2) }));

    await page.s('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => undefined);

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      generatedAt: new Date().toISOString(),
      suite: 'bowling-pwa',
      version: appVersion,
      swVersion,
      cache: { key: online.key, entries: online.count, assets: assetList.length },
      offlineLoadMs,
      offlinePlay: { dots, solPins: sol?.pins, down: mid.down, rolls: mid.rolls, result: res, calls: final.stats?.calls, triangles: final.stats?.triangles },
      shots: [`${stamp}-bowling-pwa-offline-menu.png`, `${stamp}-bowling-pwa-offline-aim.png`, `${stamp}-bowling-pwa-offline-after-roll.png`, `${stamp}-bowling-pwa-offline-result.png`].map((f) => `docs/probes/${f}`),
      ok: failed === 0,
      passed,
      total: checks.length,
      checks,
    };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-bowling-pwa.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[bowling-pwa] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} offlineLoadMs=${offlineLoadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[bowling-pwa] FATAL', error?.stack ?? error);
  process.exit(1);
});