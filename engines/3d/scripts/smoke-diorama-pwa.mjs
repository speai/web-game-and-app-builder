#!/usr/bin/env node
// 0.13.0 旗舰 08 diorama（小岛沙盘 / Tiny Isle 3D）PWA 离线实测（npm run smoke:diorama:pwa）
// 走真实用户路径（不带 ?probe=1 / ?nosw=1）：
//   1) 构建 apps/diorama → 静态服务 dist → 无头 Edge 390×844@2 打开首页
//   2) 等待 Service Worker 注册成功（dataset.sw=1）并接管页面（controller 非空）
//   3) 检查 Cache Storage：缓存名 diorama-v<ver>、条目数 ≥ 64（sw-assets.json 全部预缓存）、关键文件在缓存内
//   4) 切离线（Network.emulateNetworkConditions offline）→ reload → 仍能启动 3D 小岛、自由沙盘自动摆放得分、零报错 + 截图
//   5) 恢复联网 → 报告 docs/probes/<date>-diorama-pwa.json
// 用法：node scripts/smoke-diorama-pwa.mjs [--no-build] [--timeout-ms=180000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 180000;
const appDir = join(root, 'apps', 'diorama');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[diorama-pwa] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[diorama-pwa] vite build apps/diorama …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  for (const f of ['index.html', 'sw.js', 'sw-assets.json', 'manifest.webmanifest']) {
    if (!existsSync(join(distDir, f))) throw new Error(`dist 缺少 ${f}`);
  }
  const swSource = readFileSync(join(distDir, 'sw.js'), 'utf8');
  const swVersion = swSource.match(/const VERSION = '([^']+)'/)?.[1] ?? null;
  const swAssets = JSON.parse(readFileSync(join(distDir, 'sw-assets.json'), 'utf8'));
  const assetList = Array.isArray(swAssets) ? swAssets : (swAssets.assets ?? swAssets.files ?? Object.keys(swAssets));
  add('dist', 'sw.js VERSION 与版本一致（diorama-v<ver>）', swVersion === `diorama-v${appVersion}`, `swVersion=${swVersion}`);
  add('dist', 'sw-assets.json 非空且含关键资产（30 GLB / 16 SFX + 3 BGM / 9 贴图 / 图标）', assetList.length >= 64 && assetList.some((a) => /lighthouse\.glb$/.test(String(a))) && assetList.some((a) => /windmill\.glb$/.test(String(a))) && assetList.some((a) => /bgm-isle\.mp3$/.test(String(a))) && assetList.some((a) => /tex-diorama-grass\.jpg$/.test(String(a))) && assetList.some((a) => /place\.mp3$/.test(String(a))), `entries=${assetList.length}`);

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-diorama-pwa-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[diorama-pwa] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?governor=0`);
    await page.waitFor('window.__diorama && window.__diorama.ready === true && document.getElementById("app")?.dataset.ready === "1"', 60000, 'app ready online');
    await page.waitFor("document.getElementById('app')?.dataset.sw === '1'", 15000, 'sw registered');
    await page.waitFor("document.getElementById('app')?.dataset.manifestOk === '1'", 8000, 'manifest ok').catch(() => undefined);
    await sleep(900);

    const online = await page.evalJson(`(async () => {
      const app = document.getElementById('app');
      const reg = await navigator.serviceWorker.ready;
      const keys = await caches.keys();
      const key = keys.find((k) => k.startsWith('diorama-')) ?? keys[0] ?? null;
      let count = 0; const probe = {};
      if (key) {
        const cache = await caches.open(key);
        const reqs = await cache.keys();
        count = reqs.length;
        for (const tail of ['icons/icon-192.png', 'assets/models/lighthouse.glb', 'assets/models/windmill.glb', 'assets/audio/bgm/bgm-isle.mp3', 'assets/textures/tex-diorama-grass.jpg']) {
          probe[tail] = reqs.some((r) => r.url.endsWith('/' + tail));
        }
      }
      const info = window.__diorama.renderInfo();
      return { sw: app.dataset.sw, manifestOk: app.dataset.manifestOk, controller: !!navigator.serviceWorker.controller, active: !!reg.active, scope: reg.scope, keys, key, count, probe, phase: app.dataset.phase, attract: window.__diorama.attract(), items: info.scene.itemBatches, triangles: info.stats.triangles, calls: info.stats.calls, errors: [...window.__diorama.errors] };
    })()`, { awaitPromise: true });
    add('sw', 'Service Worker 注册成功并接管页面', online.sw === '1' && online.active && online.controller, JSON.stringify({ active: online.active, controller: online.controller, scope: online.scope }));
    add('sw', 'Cache Storage 预缓存完整（缓存名 diorama-v<ver>、条目 ≥ 64、关键资产在缓存内）', online.key === `diorama-v${appVersion}` && online.count >= 64 && Object.values(online.probe).every(Boolean), JSON.stringify({ key: online.key, count: online.count, probe: online.probe }));
    add('sw', 'manifest 自检通过（dataset.manifestOk=1）', online.manifestOk === '1', `manifestOk=${online.manifestOk}`);
    add('online', '联网首开主菜单正常（自动演示小岛运行、3D 场景已渲染）、零应用错误', online.phase === 'menu' && !!online.attract && online.attract.items >= 10 && online.triangles > 8000 && online.items >= 10 && online.errors.length === 0, `tris=${online.triangles} calls=${online.calls} attract=${JSON.stringify(online.attract)} errors=${online.errors.length}`);

    // 切离线 → reload
    await page.s('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await sleep(250);
    const tReload = Date.now();
    await page.s('Page.reload', {}, undefined, 60000);
    await page.waitFor('window.__diorama && window.__diorama.ready === true && document.getElementById("app")?.dataset.phase === "menu"', 45000, 'offline reload ready');
    const offlineLoadMs = Date.now() - tReload;
    await sleep(800);
    const off0 = await page.evalJson(`(() => { const H = window.__diorama; const info = H.renderInfo(); const app = document.getElementById('app'); return { phase: app.dataset.phase, controller: !!navigator.serviceWorker.controller, errors: [...H.errors], calls: info.stats.calls, triangles: info.stats.triangles, attract: H.attract(), vfit: app.dataset.vfit, leak: /\\b(menu|hud|pause|result|settings|howto|toast|popup|boot|photo|share)\\.[a-zA-Z]+/.test(document.body.innerText) }; })()`);
    add('offline', '断网 reload：Service Worker 接管下仍能启动（主菜单、自动演示小岛就绪、取景 ok、无 i18n 泄漏）', off0.phase === 'menu' && off0.controller === true && off0.triangles > 8000 && !!off0.attract && off0.attract.items >= 10 && off0.errors.length === 0 && !off0.leak && off0.vfit === 'ok', `loadMs=${offlineLoadMs} tris=${off0.triangles} calls=${off0.calls} attract=${JSON.stringify(off0.attract)} controller=${off0.controller} vfit=${off0.vfit}`);
    await page.screenshot(join(probesDir, `${stamp}-diorama-pwa-offline-menu.png`));

    // 离线开局：自由沙盘自动摆放，离线缓存 GLB / 音频可用
    await page.evaluate("window.__diorama.setQuality('ultra')");
    await sleep(520);
    await page.evaluate("window.__diorama.startFree({ seed: 20261028, timeOfDay: 10, weather: 'clear' }); window.__diorama.setAutoCycle(false);");
    await page.waitFor("document.getElementById('app').dataset.phase === 'playing'", 6000, 'offline playing');
    await page.evaluate("document.querySelector('.dio-tabs [data-cat=plant]').click(); window.__diorama.selectItem('tree-pine'); const c = window.__diorama.bestCell('tree-pine'); if (c) window.__diorama.tapCell(c.x, c.y);");
    await sleep(420);
    await page.evaluate("window.__diorama.autoPlaceAll(12)");
    await sleep(1000);
    await page.screenshot(join(probesDir, `${stamp}-diorama-pwa-offline-play.png`));
    const final = await page.evalJson('(() => { const H = window.__diorama; const app = document.getElementById("app"); const st = H.getState(); const info = H.renderInfo(); return { errors: [...H.errors], quality: app.dataset.quality, vfit: app.dataset.vfit, frameOk: info.frame.ok, calls: info.stats.calls, tris: info.stats.triangles, postfx: info.stats.postfx, flags: info.stats.postfxState?.flags ?? null, items: st.itemCount, score: st.score, rating: st.rating, phase: st.phase, audio: H.audioState() }; })()');
    add('offline', '断网游玩：自由沙盘真实点格子 + 自动摆放 12 件，岛屿出分（离线缓存 GLB / 音频可用）', final.phase === 'playing' && final.items >= 12 && final.score > 100 && final.rating >= 1, `items=${final.items} score=${final.score} rating=${final.rating} bgm=${JSON.stringify(final.audio?.currentMusic ?? null)}`);
    add('offline', '离线游玩 ultra 后处理生效（SSAO / Bloom / SMAA）、draw calls ≤ 140 且取景 ok', final.quality === 'ultra' && final.postfx === true && final.flags?.bloom === true && final.flags?.ssao === true && final.calls <= 140 && final.vfit === 'ok' && final.frameOk === true, `quality=${final.quality} calls=${final.calls} tris=${final.tris} flags=${JSON.stringify(final.flags)} vfit=${final.vfit}`);
    add('offline', '离线全程零应用错误', final.errors.length === 0 && page.exceptions.length === 0, JSON.stringify({ appErrors: final.errors, exceptions: page.exceptions.slice(0, 2) }));
    const realResourceErrors = page.loadingFailed.filter((e) => !/ERR_INTERNET_DISCONNECTED|ERR_NETWORK|ERR_FAILED/.test(e));
    add('runtime', '零未捕获异常 / 零 console error / 零资源加载失败（离线预期内网络错误除外）', page.consoleErrors.length === 0 && realResourceErrors.length === 0 && page.logErrors.length === 0, JSON.stringify({ consoleErrors: page.consoleErrors.slice(0, 2), loadingFailed: page.loadingFailed.slice(0, 2), logErrors: page.logErrors.slice(0, 2) }));

    await page.s('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => undefined);

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      generatedAt: new Date().toISOString(),
      suite: 'diorama-pwa',
      version: appVersion,
      swVersion,
      cache: { key: online.key, entries: online.count, assets: assetList.length },
      offlineLoadMs,
      offlinePlay: { phase: final.phase, score: final.score, items: final.items, calls: final.calls, triangles: final.tris },
      shots: [`${stamp}-diorama-pwa-offline-menu.png`, `${stamp}-diorama-pwa-offline-play.png`].map((f) => `docs/probes/${f}`),
      ok: failed === 0,
      passed,
      total: checks.length,
      checks,
    };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-diorama-pwa.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[diorama-pwa] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} offlineLoadMs=${offlineLoadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[diorama-pwa] FATAL', error?.stack ?? error);
  process.exit(1);
});