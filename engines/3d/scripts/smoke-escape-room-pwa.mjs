#!/usr/bin/env node
// 0.19.0 旗舰 11 escape-room（密室开门 / One Room Out 3D）PWA 离线实测（npm run smoke:escape-room:pwa）
// 真实用户路径（无 ?probe=1 / ?nosw=1）：注册 SW → 预缓存完整 → 切离线 reload → 真实点击开局 → 自动解谜通关结算。
// 产出：docs/probes/<date>-escape-room-pwa.json + 截图。
// 用法：node scripts/smoke-escape-room-pwa.mjs [--no-build] [--timeout-ms=180000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 180000;
const appDir = join(root, 'apps', 'escape-room');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[escape-room-pwa] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[escape-room-pwa] vite build apps/escape-room …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  for (const f of ['index.html', 'sw.js', 'sw-assets.json', 'manifest.webmanifest']) {
    if (!existsSync(join(distDir, f))) throw new Error(`dist 缺少 ${f}`);
  }
  const swSource = readFileSync(join(distDir, 'sw.js'), 'utf8');
  const swVersion = swSource.match(/const VERSION = '([^']+)'/)?.[1] ?? null;
  const swAssets = JSON.parse(readFileSync(join(distDir, 'sw-assets.json'), 'utf8'));
  const assetList = Array.isArray(swAssets) ? swAssets : (swAssets.assets ?? swAssets.files ?? Object.keys(swAssets));
  add('dist', 'sw.js VERSION 与版本一致（escape-room-v<ver>）', swVersion === `escape-room-v${appVersion}`, `swVersion=${swVersion}`);
  add(
    'dist',
    'sw-assets.json 非空且含关键资产（3 房间 GLB / 6 主题贴图 + 6 法线 / 3 BGM + 25 SFX / 2 启动屏 / 4 图标）',
    assetList.length >= 49 &&
      ['room-study.glb', 'room-lab.glb', 'room-cabin.glb'].every((t) => assetList.some((a) => String(a).endsWith(t))) &&
      assetList.some((a) => /tex-escape-study-wall\.jpg$/.test(String(a))) &&
      assetList.some((a) => /tex-escape-cabin-floor-normal\.png$/.test(String(a))) &&
      assetList.some((a) => /bgm-study\.mp3$/.test(String(a))) &&
      assetList.some((a) => /sfx-ui-tap\.mp3$/.test(String(a))) &&
      assetList.some((a) => /splash-portrait\.webp$/.test(String(a))),
    `entries=${assetList.length}`,
  );

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-esc-pwa-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[escape-room-pwa] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?governor=0`);
    await page.waitFor("window.__escape && window.__escape.ready === true && document.getElementById('app')?.dataset.ready === '1'", 90000, 'app ready online');
    await page.waitFor("document.getElementById('app')?.dataset.sw === '1'", 20000, 'sw registered');
    await page.waitFor("document.getElementById('app')?.dataset.manifestOk === '1'", 8000, 'manifest ok').catch(() => undefined);
    await sleep(900);

    const online = await page.evalJson(`(async () => {
      const app = document.getElementById('app');
      const reg = await navigator.serviceWorker.ready;
      const keys = await caches.keys();
      const key = keys.find((k) => k.startsWith('escape-room-')) ?? keys[0] ?? null;
      let count = 0; const probe = {};
      if (key) {
        const cache = await caches.open(key);
        const reqs = await cache.keys();
        count = reqs.length;
        for (const tail of ['icons/icon-192.png', 'assets/models/room-study.glb', 'assets/textures/tex-escape-lab-wall.jpg', 'assets/audio/bgm-cabin.mp3', 'assets/audio/sfx-ui-tap.mp3', 'assets/ui/splash-portrait.webp']) {
          probe[tail] = reqs.some((r) => r.url.endsWith('/' + tail));
        }
      }
      const H = window.__escape; const st = H.stageStats(); const si = H.sceneInfo();
      return { sw: app.dataset.sw, manifestOk: app.dataset.manifestOk, controller: !!navigator.serviceWorker.controller, active: !!reg.active, scope: reg.scope, keys, key, count, probe, phase: app.dataset.phase, stats: { calls: st.calls, triangles: st.triangles, textures: st.textures }, scene: si, vfit: app.dataset.vfit, errors: [...H.errors] };
    })()`, { awaitPromise: true });
    add('sw', 'Service Worker 注册成功并接管页面', online.sw === '1' && online.active && online.controller, JSON.stringify({ active: online.active, controller: online.controller, scope: online.scope }));
    add('sw', 'Cache Storage 预缓存完整（缓存名 escape-room-v<ver>、条目 ≥ 49、关键资产在缓存内）', online.key === `escape-room-v${appVersion}` && online.count >= 49 && Object.values(online.probe).every(Boolean), JSON.stringify({ key: online.key, count: online.count, probe: online.probe }));
    add('sw', 'manifest 自检通过（dataset.manifestOk=1）', online.manifestOk === '1', `manifestOk=${online.manifestOk}`);
    add('online', '联网首开主菜单正常（三房 GLB / 6 张贴图绑定 / 取景 ok）、零应用错误', online.phase === 'menu' && online.scene?.texturesBound?.length === 6 && online.stats?.triangles > 20000 && online.vfit === 'ok' && online.errors.length === 0, `tris=${online.stats?.triangles} calls=${online.stats?.calls} tex=${online.stats?.textures} vfit=${online.vfit} errors=${online.errors.length}`);

    // 切离线 → reload
    await page.s('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await sleep(250);
    const tReload = Date.now();
    await page.s('Page.reload', {}, undefined, 60000);
    await page.waitFor("window.__escape && window.__escape.ready === true && document.getElementById('app')?.dataset.phase === 'menu'", 50000, 'offline reload ready');
    const offlineLoadMs = Date.now() - tReload;
    await sleep(900);
    const off0 = await page.evalJson(`(() => { const H = window.__escape; const app = document.getElementById('app'); const st = H.stageStats(); const si = H.sceneInfo(); return { phase: app.dataset.phase, controller: !!navigator.serviceWorker.controller, errors: [...H.errors], stats: { calls: st.calls, triangles: st.triangles, textures: st.textures }, scene: si, vfit: app.dataset.vfit, leak: /\\b(menu|hud|pause|result|settings|howto|toast|popup|boot|mode|theme|btn|sheet|clue|inspect|dial|theme|level)\\.[a-zA-Z]+/.test(document.body.innerText) }; })()`);
    add('offline', '断网 reload：Service Worker 接管下仍能启动（主菜单就绪、三房取景 ok、无 i18n 泄漏）', off0.phase === 'menu' && off0.controller === true && off0.stats?.triangles > 20000 && off0.errors.length === 0 && !off0.leak && off0.vfit === 'ok', `loadMs=${offlineLoadMs} tris=${off0.stats?.triangles} calls=${off0.stats?.calls} controller=${off0.controller} vfit=${off0.vfit} leak=${off0.leak}`);
    await page.screenshot(join(probesDir, `${stamp}-escape-room-pwa-offline-menu.png`));

    // 离线开局：真实点击章节逃脱 → 章节弹层 → 点 study-1 → 自动解谜 → 结算
    await page.evaluate("window.__escape.setQuality('ultra')");
    await sleep(380);
    await page.evaluate("document.querySelector('[data-act=\"menu-story\"]')?.click()");
    await page.waitFor("!!document.querySelector('.er-sheet-levels')", 5000, 'levels sheet');
    await sleep(200);
    await page.evaluate("document.querySelector('[data-act=\"level-pick\"][data-val=\"study-1\"]')?.click()");
    await page.waitFor("document.getElementById('app')?.dataset.phase === 'playing' && window.__escape.getState().levelId === 'study-1'", 9000, 'offline study-1');
    await sleep(700);
    const play = await page.evalJson(`(() => { const H = window.__escape; const s = H.getState(); const si = H.sceneInfo(); const st = H.stageStats(); return { level: s.levelId, mode: s.mode, hotspots: si.hotspots, ringsVisible: si.ringsVisible, merged: si.mergedStatic, calls: st.calls, triangles: st.triangles, vfit: document.getElementById('app').dataset.vfit, errors: [...H.errors] }; })()`);
    await page.screenshot(join(probesDir, `${stamp}-escape-room-pwa-offline-play.png`));
    const solved = await page.evalJson('window.__escape.autoSolve(true)');
    await page.waitFor("!!document.querySelector('.er-sheet-result')", 8000, 'result sheet');
    await sleep(480);
    await page.screenshot(join(probesDir, `${stamp}-escape-room-pwa-offline-result.png`));
    const final = await page.evalJson(`(() => { const H = window.__escape; const app = document.getElementById('app'); const st = H.stageStats(); const best = H.bestsFor('study-1'); const s = H.getState(); return { errors: [...H.errors], quality: app.dataset.quality, vfit: app.dataset.vfit, phase: app.dataset.phase, result: app.dataset.result, score: s.result?.score ?? 0, stars: s.result?.stars ?? 0, sheet: !!document.querySelector('.er-sheet-result'), best, stats: { calls: st.calls, triangles: st.triangles, textures: st.textures }, wl: H.whitelabel() }; })()`);
    add('offline', '断网游玩：真实点击章节逃脱 → 选 study-1 进房（11 热点光环可见 / 房间合批 / 取景 ok）', play.level === 'study-1' && play.mode === 'story' && play.hotspots === 11 && play.ringsVisible === 11 && play.merged >= 150 && play.vfit === 'ok' && play.errors.length === 0, `rings=${play.ringsVisible} merged=${play.merged} calls=${play.calls} tris=${play.triangles}`);
    add('offline', '离线自动解谜通关：结算弹层弹出、成绩与星数写入本地最佳、ultra 后处理生效', solved?.phase === 'escaped' && final.sheet === true && final.result === 'escaped' && final.score > 0 && final.stars >= 1 && final.best?.plays >= 1 && final.quality === 'ultra', `steps=${solved?.steps} score=${final.score} stars=${final.stars} best=${JSON.stringify(final.best)} quality=${final.quality}`);
    add('offline', '离线全程零应用错误、取景 ok', final.errors.length === 0 && page.exceptions.length === 0 && final.vfit === 'ok', JSON.stringify({ appErrors: final.errors, exceptions: page.exceptions.slice(0, 2), vfit: final.vfit }));
    const realResourceErrors = page.loadingFailed.filter((e) => !/ERR_INTERNET_DISCONNECTED|ERR_NETWORK|ERR_FAILED/.test(e));
    add('runtime', '零未捕获异常 / 零 console error / 零资源加载失败（离线预期内网络错误除外）', page.consoleErrors.length === 0 && realResourceErrors.length === 0 && page.logErrors.length === 0, JSON.stringify({ consoleErrors: page.consoleErrors.slice(0, 2), loadingFailed: page.loadingFailed.slice(0, 2), logErrors: page.logErrors.slice(0, 2) }));

    await page.s('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => undefined);

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      generatedAt: new Date().toISOString(),
      suite: 'escape-room-pwa',
      version: appVersion,
      swVersion,
      cache: { key: online.key, entries: online.count, assets: assetList.length },
      offlineLoadMs,
      offlinePlay: { play, steps: solved?.steps ?? 0, result: { score: final.score, stars: final.stars }, calls: final.stats.calls, triangles: final.stats.triangles },
      shots: [`${stamp}-escape-room-pwa-offline-menu.png`, `${stamp}-escape-room-pwa-offline-play.png`, `${stamp}-escape-room-pwa-offline-result.png`].map((f) => `docs/probes/${f}`),
      ok: failed === 0,
      passed,
      total: checks.length,
      checks,
    };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-escape-room-pwa.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[escape-room-pwa] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} offlineLoadMs=${offlineLoadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[escape-room-pwa] FATAL', error?.stack ?? error);
  process.exit(2);
});