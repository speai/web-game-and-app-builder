#!/usr/bin/env node
// 0.5.0 旗舰 02 tilt-maze PWA 离线实测（npm run smoke:tilt-maze:pwa）
// 走真实用户路径（不带 ?probe=1 / ?nosw=1）：
//   1) 构建 apps/tilt-maze → 静态服务 dist → 无头 Edge 390×844@2 打开首页
//   2) 等待 Service Worker 注册成功（dataset.sw=1）并接管页面（controller 非空）
//   3) 检查 Cache Storage：缓存名 tilt-maze-v<ver>、条目数 ≥ 40（sw-assets.json 全部预缓存）、关键文件在缓存内
//   4) 切离线（Network.emulateNetworkConditions offline）→ reload → 仍能启动 3D 场景、开局吃星得分、零报错 + 截图
//   5) 恢复联网 → 报告 docs/probes/<date>-tilt-maze-pwa.json
// 用法：node scripts/smoke-tilt-maze-pwa.mjs [--no-build] [--timeout-ms=180000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 180000;
const appDir = join(root, 'apps', 'tilt-maze');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[tilt-maze-pwa] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[tilt-maze-pwa] vite build apps/tilt-maze …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  for (const f of ['index.html', 'sw.js', 'sw-assets.json', 'manifest.webmanifest']) {
    if (!existsSync(join(distDir, f))) throw new Error(`dist 缺少 ${f}`);
  }
  const swSource = readFileSync(join(distDir, 'sw.js'), 'utf8');
  const swVersion = swSource.match(/const VERSION = '([^']+)'/)?.[1] ?? null;
  const swAssets = JSON.parse(readFileSync(join(distDir, 'sw-assets.json'), 'utf8'));
  const assetList = Array.isArray(swAssets) ? swAssets : (swAssets.assets ?? swAssets.files ?? Object.keys(swAssets));
  add('dist', 'sw.js VERSION 与版本一致（tilt-maze-v<ver>）', swVersion === `tilt-maze-v${appVersion}`, `swVersion=${swVersion}`);
  add('dist', 'sw-assets.json 非空且含关键资产（GLB / 音频 / 图标）', assetList.length >= 35 && assetList.some((a) => /tile-floor\.glb$/.test(String(a))) && assetList.some((a) => /bgm-garden-waltz\.mp3$/.test(String(a))), `entries=${assetList.length}`);

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-tilt-pwa-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[tilt-maze-pwa] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?governor=0`);
    await page.waitFor('window.__tiltMaze && window.__tiltMaze.ready === true', 60000, 'app ready online');
    await page.waitFor("document.getElementById('app')?.dataset.sw === '1'", 15000, 'sw registered');
    await page.waitFor("document.getElementById('app')?.dataset.manifestOk === '1'", 8000, 'manifest ok').catch(() => undefined);
    await sleep(900);

    const online = await page.evalJson(`(async () => {
      const app = document.getElementById('app');
      const reg = await navigator.serviceWorker.ready;
      const keys = await caches.keys();
      const key = keys.find((k) => k.startsWith('tilt-maze-')) ?? keys[0] ?? null;
      let count = 0; const probe = {};
      if (key) {
        const cache = await caches.open(key);
        const reqs = await cache.keys();
        count = reqs.length;
        for (const tail of ['icons/icon-192.png', 'assets/models/tile-floor.glb', 'assets/audio/bgm-garden-waltz.mp3', 'assets/textures/tex-garden-stone.jpg']) {
          probe[tail] = reqs.some((r) => r.url.endsWith('/' + tail));
        }
      }
      return { sw: app.dataset.sw, manifestOk: app.dataset.manifestOk, controller: !!navigator.serviceWorker.controller, active: !!reg.active, scope: reg.scope, keys, key, count, probe, phase: window.__tiltMaze.getState().phase, errors: [...window.__tiltMaze.errors] };
    })()`, { awaitPromise: true });
    add('sw', 'Service Worker 注册成功并接管页面', online.sw === '1' && online.active && online.controller, JSON.stringify({ active: online.active, controller: online.controller, scope: online.scope }));
    add('sw', 'Cache Storage 预缓存完整（缓存名 tilt-maze-v<ver>、条目 ≥ 40、关键资产在缓存内）', online.key === `tilt-maze-v${appVersion}` && online.count >= 40 && Object.values(online.probe).every(Boolean), JSON.stringify({ key: online.key, count: online.count, probe: online.probe }));
    add('sw', 'manifest 自检通过（dataset.manifestOk=1）', online.manifestOk === '1', `manifestOk=${online.manifestOk}`);
    add('online', '联网首开主菜单正常、零应用错误', online.phase === 'menu' && online.errors.length === 0, `phase=${online.phase} errors=${online.errors.length}`);

    // 切离线 → reload
    await page.s('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await sleep(250);
    const tReload = Date.now();
    await page.s('Page.reload', {}, undefined, 60000);
    await page.waitFor('window.__tiltMaze && window.__tiltMaze.ready === true && window.__tiltMaze.getState().phase === "menu"', 45000, 'offline reload ready');
    const offlineLoadMs = Date.now() - tReload;
    await sleep(700);
    const off0 = await page.evalJson(`(() => { const H = window.__tiltMaze; const st = H.getState(); const stats = H.stageStats(); return { phase: st.phase, controller: !!navigator.serviceWorker.controller, errors: [...H.errors], calls: stats?.calls ?? 0, triangles: stats?.triangles ?? 0, leak: /\\b(menu|hud|pause|clear|result|settings)\\.[a-zA-Z]+/.test(document.body.innerText) }; })()`);
    add('offline', '断网 reload：Service Worker 接管下仍能启动（phase=menu、3D 场景已渲染）', off0.phase === 'menu' && off0.controller === true && off0.triangles > 5000 && off0.errors.length === 0 && !off0.leak, `loadMs=${offlineLoadMs} tris=${off0.triangles} calls=${off0.calls} controller=${off0.controller}`);

    // 离线开局：吃星得分
    await page.evaluate("window.__tiltMaze.setQuality('ultra')");
    await sleep(500);
    await page.evaluate("window.__tiltMaze.start('campaign', { levelIndex: 0, skipCountdown: true })");
    await page.waitFor("window.__tiltMaze.getState().phase === 'playing'", 6000, 'offline playing');
    await page.evaluate("window.__tiltMaze.setAutoInput('win')");
    let score = 0;
    let phase = 'playing';
    let starsGot = 0;
    let stats = null;
    for (let i = 0; i < 14; i += 1) {
      await sleep(1000);
      const cur = await page.evalJson('(() => { const H = window.__tiltMaze; const st = H.getState(); return { score: st.score, phase: st.phase, starsGot: st.starsGot, stats: H.stageStats(), errors: [...H.errors], frame: H.frame() }; })()');
      score = cur.score;
      phase = cur.phase;
      starsGot = cur.starsGot;
      stats = cur.stats;
      if (phase === 'clear' || phase === 'result') break;
    }
    const shotFile = join(probesDir, `${stamp}-tilt-maze-pwa-offline.png`);
    await page.screenshot(shotFile);
    const final = await page.evalJson('(() => { const H = window.__tiltMaze; return { errors: [...H.errors], quality: document.getElementById("app").dataset.quality, frame: H.frame() }; })()');
    add('offline', '断网游玩：吃星并抵达终点得分（离线缓存 GLB/音频可用）', score > 0 && (phase === 'clear' || phase === 'result'), `phase=${phase} score=${score} stars=${starsGot}`);
    add('offline', '离线游玩 ultra 后处理生效且取景 vfit 通过', final.quality === 'ultra' && stats?.postfx === true && final.frame?.ok === true, `quality=${final.quality} calls=${stats?.calls} tris=${stats?.triangles} frameOk=${final.frame?.ok}`);
    add('offline', '离线全程零应用错误', final.errors.length === 0 && page.exceptions.length === 0, JSON.stringify({ appErrors: final.errors, exceptions: page.exceptions.slice(0, 2) }));
    add('runtime', '零未捕获异常 / 零 console error / 零资源加载失败', page.consoleErrors.length === 0 && page.loadingFailed.length === 0 && page.logErrors.length === 0, JSON.stringify({ consoleErrors: page.consoleErrors.slice(0, 2), loadingFailed: page.loadingFailed.slice(0, 2), logErrors: page.logErrors.slice(0, 2) }));

    await page.s('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => undefined);

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      generatedAt: new Date().toISOString(),
      suite: 'tilt-maze-pwa',
      version: appVersion,
      swVersion,
      cache: { key: online.key, entries: online.count, assets: assetList.length },
      offlineLoadMs,
      offlinePlay: { phase, score, starsGot },
      shot: shotFile.slice(root.length + 1).replaceAll('\\', '/'),
      ok: failed === 0,
      passed,
      total: checks.length,
      checks,
    };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-tilt-maze-pwa.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[tilt-maze-pwa] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} offlineLoadMs=${offlineLoadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[tilt-maze-pwa] FATAL', error?.stack ?? error);
  process.exit(1);
});