#!/usr/bin/env node
// 0.26.0 旗舰 18 idle-mine3d（放置小矿 / Idle Mine 3D）PWA 离线实测（npm run smoke:idle-mine3d:pwa）
// 真实用户路径（无 ?capture=1 / ?nosw=1）：注册 SW → 预缓存 22 GLB + 12 贴图 + 19 音频 → 切离线 reload →
//   真实点击「开始挖矿」→ 真实 Pointer 敲矿脉 30 次 + 点击升级卡 → 自动收工结算 → 返回菜单 → 真实点「矿潮冲刺」→ 开始 → 75 秒完赛结算。
// 产出：docs/probes/<date>-idle-mine3d-pwa.json + 截图。
// 用法：node scripts/smoke-idle-mine3d-pwa.mjs [--no-build] [--timeout-ms=220000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 220000;
const appDir = join(root, 'apps', 'idle-mine3d');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[idle-mine3d-pwa] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};
const SNAP = 'window.__idleMine3d.snapshot()';
const LEAK_RE = '/\\b(menu|hud|mode|theme|up|pause|settings|offline|result|toast|common|brand|star|quality|a11y|hint|boot|error)\\.[a-zA-Z]{2,}/';

async function main() {
  if (!noBuild) {
    console.log('[idle-mine3d-pwa] vite build apps/idle-mine3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  for (const f of ['index.html', 'sw.js', 'sw-assets.json', 'manifest.webmanifest']) {
    if (!existsSync(join(distDir, f))) throw new Error(`dist 缺少 ${f}`);
  }
  const swSource = readFileSync(join(distDir, 'sw.js'), 'utf8');
  const swVersion = swSource.match(/const VERSION = '([^']+)'/)?.[1] ?? null;
  const swAssets = JSON.parse(readFileSync(join(distDir, 'sw-assets.json'), 'utf8'));
  const assetList = Array.isArray(swAssets) ? swAssets : [];
  add('dist', 'sw.js VERSION 与版本一致（idle-mine3d-v<ver>）', swVersion === `idle-mine3d-v${appVersion}`, `swVersion=${swVersion}`);
  const need = ['crystal-cluster.glb', 'miner.glb', 'ore-vein-crystal.glb', 'ore-vein-gold.glb', 'ore-vein-lava.glb', 'mine-cart.glb', 'pickaxe.glb', 'support-frame.glb', 'lantern.glb'];
  add(
    'dist',
    'sw-assets.json 含全部 22 GLB / 12 张贴图（3 洞窟壁画 + 3 宝石 + 3 岩壁 + 3 法线）/ 19 段音频（3 BGM + 16 SFX）/ 4 图标 / 2 启动屏（59 条）',
    assetList.length === 59 &&
      need.every((t) => assetList.some((a) => a === `./assets/models/${t}`)) &&
      assetList.filter((a) => /\/assets\/models\/[^/]+\.glb$/.test(a)).length === 22 &&
      assetList.filter((a) => /\/assets\/textures\/tex-idlemine-.*\.jpg$/.test(a)).length === 12 &&
      assetList.filter((a) => /\/assets\/audio\/.*\.mp3$/.test(a)).length === 19 &&
      assetList.some((a) => a.endsWith('splash-portrait.webp')) &&
      assetList.some((a) => a.endsWith('icons/icon-192.png')),
    `entries=${assetList.length} glb=${assetList.filter((a) => /\.glb$/.test(a)).length} tex=${assetList.filter((a) => /tex-idlemine-.*\.jpg$/.test(a)).length} mp3=${assetList.filter((a) => /\.mp3$/.test(a)).length}`,
  );

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-idle-pwa-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[idle-mine3d-pwa] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?governor=0`);
    await page.waitFor("window.__idleMine3d && window.__idleMine3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'app ready online');
    await page.waitFor("document.getElementById('app')?.dataset.sw === '1'", 30000, 'sw registered');
    await page.waitFor('!!navigator.serviceWorker.controller', 15000, 'sw controller').catch(() => undefined);
    await page.waitFor("document.getElementById('app')?.dataset.manifestOk === '1'", 8000, 'manifest ok').catch(() => undefined);
    await sleep(1200);
    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(200);

    const online = await page.evalJson(`(async () => {
      const app = document.getElementById('app');
      const reg = await navigator.serviceWorker.ready;
      const keys = await caches.keys();
      const key = keys.find((k) => k.startsWith('idle-mine3d-')) ?? keys[0] ?? null;
      let count = 0; const probe = {};
      if (key) {
        const cache = await caches.open(key);
        const reqs = await cache.keys();
        count = reqs.length;
        for (const tail of ['icons/icon-192.png', 'assets/models/miner.glb', 'assets/models/crystal-cluster.glb', 'assets/models/ore-vein-gold.glb', 'assets/models/mine-cart.glb', 'assets/textures/tex-idlemine-cave-crystal.jpg', 'assets/textures/tex-idlemine-wall-gold.jpg', 'assets/textures/tex-idlemine-wall-lava-normal.jpg', 'assets/textures/tex-idlemine-gem-crystal.jpg', 'assets/audio/bgm-crystal-cavern.mp3', 'assets/audio/sfx-tap.mp3', 'assets/ui/splash-portrait.webp']) {
          probe[tail] = reqs.some((r) => r.url.endsWith('/' + tail));
        }
      }
      const H = window.__idleMine3d; const s = H.snapshot(); const st = s.stats || {};
      return { sw: app.dataset.sw, manifestOk: app.dataset.manifestOk, controller: !!navigator.serviceWorker.controller, active: !!reg.active, scope: reg.scope, keys, key, count, probe, screen: s.screen, stats: { calls: st.calls, triangles: st.triangles, textures: st.textures, quality: st.quality, postfx: st.postfx, props: st.props, lights: st.lights }, title: document.title, errors: [...H.errors] };
    })()`, { awaitPromise: true });
    add('sw', 'Service Worker 注册成功并接管页面', online.sw === '1' && online.active && online.controller, JSON.stringify({ active: online.active, controller: online.controller, scope: online.scope }));
    add('sw', 'Cache Storage 预缓存完整（缓存名 idle-mine3d-v<ver>、条目 ≥ 62：壳层 + 构建产物 + 22 GLB / 12 贴图 / 19 音频 / 图标 / 启动屏）', online.key === `idle-mine3d-v${appVersion}` && online.count >= 62 && Object.values(online.probe).every(Boolean), JSON.stringify({ key: online.key, count: online.count, probe: online.probe }));
    add('sw', 'manifest 自检通过（dataset.manifestOk=1）', online.manifestOk === '1', `manifestOk=${online.manifestOk}`);
    add('online', '联网首开主菜单正常（ultra 后处理 / ≥24 贴图 / 主菜单 3D 布景 / 5 灯 / 零应用错误）', online.screen === 'menu' && online.stats?.quality === 'ultra' && online.stats?.postfx === true && online.stats?.textures >= 24 && online.stats?.triangles > 20000 && online.stats?.props >= 24 && online.stats?.lights === 5 && online.errors.length === 0, `tris=${online.stats?.triangles} calls=${online.stats?.calls} tex=${online.stats?.textures} props=${online.stats?.props} q=${online.stats?.quality} errors=${online.errors.length}`);

    await page.s('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await sleep(250);
    const tReload = Date.now();
    await page.s('Page.reload', {}, undefined, 60000);
    await page.waitFor("window.__idleMine3d && window.__idleMine3d.ready === true && document.getElementById('app')?.dataset.phase === 'menu'", 60000, 'offline reload ready');
    const offlineLoadMs = Date.now() - tReload;
    await sleep(1100);
    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(200);
    const off0 = await page.evalJson(`(() => { const H = window.__idleMine3d; const s = H.snapshot(); const st = s.stats || {}; return { screen: s.screen, controller: !!navigator.serviceWorker.controller, errors: [...H.errors], stats: { calls: st.calls, triangles: st.triangles, textures: st.textures, quality: st.quality, props: st.props, geometries: st.geometries, lights: st.lights }, title: document.querySelector('.im-brand-title')?.textContent?.trim() ?? '', themes: document.querySelectorAll('.im-menu [data-act=\"pick-theme\"]').length, modes: document.querySelectorAll('.im-menu [data-act=\"pick-mode\"]').length, leak: ${LEAK_RE}.test(document.body.innerText) }; })()`);
    add('offline', '断网 reload：Service Worker 接管下仍能启动（主菜单就绪 / ultra / ≥24 贴图 / 22 GLB 布景就绪 / 标题「放置小矿」/ 3 主题 · 3 模式 / 无 i18n 泄漏）', off0.screen === 'menu' && off0.controller === true && off0.stats?.triangles > 20000 && off0.stats?.textures >= 24 && off0.stats?.quality === 'ultra' && off0.stats?.props >= 24 && off0.stats?.lights === 5 && off0.errors.length === 0 && !off0.leak && off0.title === '放置小矿' && off0.themes === 3 && off0.modes === 3, `loadMs=${offlineLoadMs} tris=${off0.stats?.triangles} calls=${off0.stats?.calls} tex=${off0.stats?.textures} props=${off0.stats?.props} controller=${off0.controller} leak=${off0.leak} title=${off0.title}`);
    await page.screenshot(join(probesDir, `${stamp}-idle-mine3d-pwa-offline-menu.png`));

    // 离线开局：真实点击「开始挖矿」→ 水晶矿洞 · 经典放置
    await page.evaluate("document.querySelector('.im-menu [data-act=\"start\"]')?.click()");
    await page.waitFor(`${SNAP}.screen === 'play'`, 15000, 'offline play');
    await sleep(500);
    await page.evaluate("(() => { const z = document.querySelector('.im-play [data-tap-zone]'); for (let i = 0; i < 30; i += 1) { z?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 300 + i, pointerType: 'touch', isPrimary: true, clientX: 195, clientY: 430 })); z?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 300 + i, pointerType: 'touch', isPrimary: true, clientX: 195, clientY: 430 })); } })()");
    await sleep(400);
    const play = await page.evalJson(`(() => { const H = window.__idleMine3d; const s = H.snapshot(); const st = s.stats || {}; const sg = s.stage || {}; return { screen: s.screen, phase: s.phase, mode: s.mode, theme: s.theme, clicks: s.clicks, ore: s.ore, quality: st.quality, triangles: st.triangles, props: st.props, lights: st.lights, calls: st.calls, flags: sg.postfxState?.flags ?? sg.flags ?? null, errors: [...H.errors] }; })()`);
    await page.screenshot(join(probesDir, `${stamp}-idle-mine3d-pwa-offline-play.png`));
    add('offline', '断网开局：真实点击「开始挖矿」→ 水晶矿洞经典放置（真实 Pointer 敲 30 次：clicks=30 · 矿石入账 · ultra + SSAO·Bloom·SMAA · 布景 ≥24 件 · 5 灯 · 零错误）', play.screen === 'play' && play.phase === 'playing' && play.mode === 'mine' && play.theme === 'crystal' && play.clicks === 30 && play.ore > 0 && play.quality === 'ultra' && play.flags?.ssao === true && play.flags?.bloom === true && play.flags?.smaa === true && play.props >= 24 && play.lights === 5 && play.triangles > 25000 && play.errors.length === 0, JSON.stringify(play));

    // 离线收工结算
    const fin = await page.evalJson(`(() => { const H = window.__idleMine3d; const s = H.autoFinish(40); const el = document.querySelector('.im-result'); const r = s.result || {}; return { screen: s.screen, r, title: document.querySelector('[data-res-title]')?.textContent?.trim() ?? '', acts: [...(el?.querySelectorAll('[data-res-actions] [data-act]') ?? [])].map((b) => b.dataset.act).join(','), save: s.save, errors: [...H.errors], leak: ${LEAK_RE}.test(document.body.innerText) }; })()`);
    await sleep(900);
    await page.screenshot(join(probesDir, `${stamp}-idle-mine3d-pwa-offline-result.png`));
    add('offline', '离线收工：autoFinish → 经典放置结算 DOM（满载而归 / 深度与总矿石 > 0 / 星级 0–3 / 动作 next·again·menu / 存档 bestDepth ≥ 1 · plays ≥ 1 / 无泄漏 / 零错误）', fin.screen === 'result' && fin.r?.mode === 'mine' && fin.r?.theme === 'crystal' && fin.r?.depth >= 1 && fin.r?.totalOre > 0 && fin.r?.stars >= 0 && fin.r?.stars <= 3 && fin.title === '满载而归' && fin.acts === 'next,again,menu' && fin.save?.bestDepth >= 1 && fin.save?.plays >= 1 && fin.errors.length === 0 && fin.leak === false, JSON.stringify({ r: fin.r, title: fin.title, acts: fin.acts, save: fin.save }));

    // 返回菜单 → 真实点矿潮冲刺 → 开始 → 75 秒完赛结算
    await page.evaluate("document.querySelector('[data-res-actions] [data-act=\"menu\"]')?.click()");
    await page.waitFor(`${SNAP}.screen === 'menu'`, 10000, 'offline menu');
    await sleep(650);
    await page.evaluate("document.querySelector('.im-menu [data-act=\"pick-mode\"][data-mode=\"rush\"]')?.click()");
    await sleep(420);
    await page.evaluate("document.querySelector('.im-menu [data-act=\"start\"]')?.click()");
    await page.waitFor(`${SNAP}.screen === 'play'`, 15000, 'offline rush play');
    await sleep(600);
    const rush0 = await page.evalJson(`(() => { const s = window.__idleMine3d.snapshot(); const st = s.stats || {}; return { mode: s.mode, theme: s.theme, timeLeft: s.timeLeft, quality: st.quality, triangles: st.triangles, tex: st.textures, errors: [...window.__idleMine3d.errors] }; })()`);
    const rushFin = await page.evalJson(`(() => { const H = window.__idleMine3d; const s = H.autoFinish(75); const r = s.result || {}; return { screen: s.screen, r, save: s.save, kicker: document.querySelector('[data-res-kicker]')?.textContent?.trim() ?? '', errors: [...H.errors] }; })()`);
    await sleep(900);
    await page.screenshot(join(probesDir, `${stamp}-idle-mine3d-pwa-offline-rush-result.png`));
    add('offline', '离线矿潮冲刺：真实点「矿潮冲刺」→ 进入水晶矿洞 60 秒倒计时（ultra · 新主题 GLB 与贴图均来自 SW 缓存 · 零错误）→ 完赛结算（mode=rush · 星级 1–3 · 存档 rushBest/rushStars 写入）', rush0.mode === 'rush' && rush0.theme === 'crystal' && rush0.timeLeft > 50 && rush0.timeLeft <= 60 && rush0.quality === 'ultra' && rush0.triangles > 25000 && rush0.tex >= 24 && rush0.errors.length === 0 && rushFin.screen === 'result' && rushFin.r?.mode === 'rush' && rushFin.r?.theme === 'crystal' && rushFin.r?.totalOre > 0 && rushFin.r?.stars >= 1 && rushFin.r?.stars <= 3 && rushFin.save?.rushBest >= rushFin.r?.totalOre && rushFin.save?.rushStars === rushFin.r?.stars && rushFin.errors.length === 0, JSON.stringify({ rush0, r: rushFin.r, save: rushFin.save, kicker: rushFin.kicker }));

    add('offline', '离线全程零应用错误', rushFin.errors.length === 0 && page.exceptions.length === 0, JSON.stringify({ appErrors: rushFin.errors, exceptions: page.exceptions.slice(0, 2) }));
    const realResourceErrors = page.loadingFailed.filter((e) => !/ERR_INTERNET_DISCONNECTED|ERR_NETWORK|ERR_FAILED/.test(e));
    add('runtime', '零未捕获异常 / 零 console error / 零资源加载失败（离线预期内网络错误除外）', page.consoleErrors.length === 0 && realResourceErrors.length === 0 && page.logErrors.length === 0 && page.httpErrors.length === 0, JSON.stringify({ consoleErrors: page.consoleErrors.slice(0, 2), loadingFailed: page.loadingFailed.slice(0, 2), http: page.httpErrors.slice(0, 2), logErrors: page.logErrors.slice(0, 2) }));

    await page.s('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => undefined);

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      generatedAt: new Date().toISOString(),
      suite: 'idle-mine3d-pwa',
      version: appVersion,
      swVersion,
      cache: { key: online.key, entries: online.count, assets: assetList.length },
      offlineLoadMs,
      offlinePlay: { play: { clicks: play.clicks, ore: play.ore, calls: play.calls, triangles: play.triangles }, result: { stars: fin.r?.stars, totalOre: fin.r?.totalOre, depth: fin.r?.depth }, rush: { theme: rush0.theme, calls: rush0.calls, triangles: rush0.triangles, stars: rushFin.r?.stars, totalOre: rushFin.r?.totalOre } },
      shots: [`${stamp}-idle-mine3d-pwa-offline-menu.png`, `${stamp}-idle-mine3d-pwa-offline-play.png`, `${stamp}-idle-mine3d-pwa-offline-result.png`, `${stamp}-idle-mine3d-pwa-offline-rush-result.png`].map((f) => `docs/probes/${f}`),
      ok: failed === 0,
      passed,
      total: checks.length,
      checks,
    };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-idle-mine3d-pwa.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[idle-mine3d-pwa] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} offlineLoadMs=${offlineLoadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[idle-mine3d-pwa] FATAL', error?.stack ?? error);
  process.exit(2);
});
