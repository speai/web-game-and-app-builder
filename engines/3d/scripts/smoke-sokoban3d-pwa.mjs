#!/usr/bin/env node
// 0.12.0 旗舰 07 sokoban3d（立体推箱）PWA 离线实测（npm run smoke:sokoban3d:pwa）
// 走真实用户路径（不带 ?probe=1 / ?nosw=1）：
//   1) 构建 apps/sokoban3d → 静态服务 dist → 无头 Edge 390×844@2 打开首页
//   2) 等待 Service Worker 注册成功（dataset.sw=1）并接管页面（controller 非空）
//   3) 检查 Cache Storage：缓存名 sokoban3d-v<ver>、条目数 ≥ 63（sw-assets.json 全部预缓存）、关键文件在缓存内
//   4) 切离线（Network.emulateNetworkConditions offline）→ reload → 仍能启动 3D 场景、开局自动托管通关、零报错 + 截图
//   5) 恢复联网 → 报告 docs/probes/<date>-sokoban3d-pwa.json
// 用法：node scripts/smoke-sokoban3d-pwa.mjs [--no-build] [--timeout-ms=180000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 180000;
const appDir = join(root, 'apps', 'sokoban3d');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[sokoban3d-pwa] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[sokoban3d-pwa] vite build apps/sokoban3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  for (const f of ['index.html', 'sw.js', 'sw-assets.json', 'manifest.webmanifest']) {
    if (!existsSync(join(distDir, f))) throw new Error(`dist 缺少 ${f}`);
  }
  const swSource = readFileSync(join(distDir, 'sw.js'), 'utf8');
  const swVersion = swSource.match(/const VERSION = '([^']+)'/)?.[1] ?? null;
  const swAssets = JSON.parse(readFileSync(join(distDir, 'sw-assets.json'), 'utf8'));
  const assetList = Array.isArray(swAssets) ? swAssets : (swAssets.assets ?? swAssets.files ?? Object.keys(swAssets));
  add('dist', 'sw.js VERSION 与版本一致（sokoban3d-v<ver>）', swVersion === `sokoban3d-v${appVersion}`, `swVersion=${swVersion}`);
  add('dist', 'sw-assets.json 非空且含关键资产（25 个 GLB / 20 SFX + 3 BGM / 9 贴图 / 图标）', assetList.length >= 63 && assetList.some((a) => /hero\.glb$/.test(String(a))) && assetList.some((a) => /igloo-dome\.glb$/.test(String(a))) && assetList.some((a) => /bgm-igloo\.mp3$/.test(String(a))) && assetList.some((a) => /tex-sokoban3d-wood-planks\.jpg$/.test(String(a))) && assetList.some((a) => /blocked\.mp3$/.test(String(a))), `entries=${assetList.length}`);

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-sokoban-pwa-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[sokoban3d-pwa] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?governor=0`);
    await page.waitFor('window.__sokoban && window.__sokoban.ready === true && document.getElementById("app")?.dataset.ready === "1"', 60000, 'app ready online');
    await page.waitFor("document.getElementById('app')?.dataset.sw === '1'", 15000, 'sw registered');
    await page.waitFor("document.getElementById('app')?.dataset.manifestOk === '1'", 8000, 'manifest ok').catch(() => undefined);
    await sleep(900);

    const online = await page.evalJson(`(async () => {
      const app = document.getElementById('app');
      const reg = await navigator.serviceWorker.ready;
      const keys = await caches.keys();
      const key = keys.find((k) => k.startsWith('sokoban3d-')) ?? keys[0] ?? null;
      let count = 0; const probe = {};
      if (key) {
        const cache = await caches.open(key);
        const reqs = await cache.keys();
        count = reqs.length;
        for (const tail of ['icons/icon-192.png', 'assets/models/hero.glb', 'assets/models/igloo-dome.glb', 'assets/audio/bgm/bgm-igloo.mp3', 'assets/textures/tex-sokoban3d-wood-planks.jpg']) {
          probe[tail] = reqs.some((r) => r.url.endsWith('/' + tail));
        }
      }
      const info = window.__sokoban.renderInfo();
      return { sw: app.dataset.sw, manifestOk: app.dataset.manifestOk, controller: !!navigator.serviceWorker.controller, active: !!reg.active, scope: reg.scope, keys, key, count, probe, phase: app.dataset.phase, attract: !!window.__sokoban.attract(), boxes: info.scene.boxes, theme: info.scene.theme, triangles: info.stats.triangles, calls: info.stats.calls, errors: [...window.__sokoban.errors] };
    })()`, { awaitPromise: true });
    add('sw', 'Service Worker 注册成功并接管页面', online.sw === '1' && online.active && online.controller, JSON.stringify({ active: online.active, controller: online.controller, scope: online.scope }));
    add('sw', 'Cache Storage 预缓存完整（缓存名 sokoban3d-v<ver>、条目 ≥ 63、关键资产在缓存内）', online.key === `sokoban3d-v${appVersion}` && online.count >= 63 && Object.values(online.probe).every(Boolean), JSON.stringify({ key: online.key, count: online.count, probe: online.probe }));
    add('sw', 'manifest 自检通过（dataset.manifestOk=1）', online.manifestOk === '1', `manifestOk=${online.manifestOk}`);
    add('online', '联网首开主菜单正常（自动演示运行、3D 演示房间已渲染 ≥2 个木箱）、零应用错误', online.phase === 'menu' && online.attract === true && online.triangles > 5000 && online.boxes >= 2 && online.errors.length === 0, `tris=${online.triangles} calls=${online.calls} boxes=${online.boxes} errors=${online.errors.length}`);

    // 切离线 → reload
    await page.s('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await sleep(250);
    const tReload = Date.now();
    await page.s('Page.reload', {}, undefined, 60000);
    await page.waitFor('window.__sokoban && window.__sokoban.ready === true && document.getElementById("app")?.dataset.phase === "menu"', 45000, 'offline reload ready');
    const offlineLoadMs = Date.now() - tReload;
    await sleep(800);
    const off0 = await page.evalJson(`(() => { const H = window.__sokoban; const info = H.renderInfo(); const app = document.getElementById('app'); return { phase: app.dataset.phase, controller: !!navigator.serviceWorker.controller, errors: [...H.errors], calls: info.stats.calls, triangles: info.stats.triangles, boxes: info.scene.boxes, theme: info.scene.theme, vfit: app.dataset.vfit, leak: /\\b(menu|hud|pause|result|settings|howto|toast|popup)\\.[a-zA-Z]+/.test(document.body.innerText) }; })()`);
    add('offline', '断网 reload：Service Worker 接管下仍能启动（主菜单、3D 演示房间就绪、取景 ok、无 i18n 泄漏）', off0.phase === 'menu' && off0.controller === true && off0.triangles > 5000 && off0.boxes >= 2 && off0.errors.length === 0 && !off0.leak && off0.vfit === 'ok', `loadMs=${offlineLoadMs} tris=${off0.triangles} calls=${off0.calls} boxes=${off0.boxes} controller=${off0.controller} vfit=${off0.vfit}`);
    await page.screenshot(join(probesDir, `${stamp}-sokoban3d-pwa-offline-menu.png`));

    // 离线开局：自动托管推箱，能进入游玩并得分/通关
    await page.evaluate("window.__sokoban.setQuality('ultra')");
    await sleep(520);
    await page.evaluate("window.__sokoban.start('level', { level: 0, skipCountdown: true, })");
    await page.waitFor("document.getElementById('app').dataset.phase === 'playing'", 6000, 'offline playing');
    await page.evaluate("window.__sokoban.autoInput(true)");
    let score = 0;
    let phase = 'playing';
    let moves = 20;
    let stats = null;
    for (let i = 0; i < 20; i += 1) {
      await sleep(600);
      const cur = await page.evalJson('(() => { const H = window.__sokoban; const st = H.getState(); return { score: st.score, movesLeft: Math.max(0, st.par + 3 - st.moves), phase: document.getElementById("app").dataset.phase, stats: H.stageStats(), errors: [...H.errors] }; })()');
      score = cur.score;
      moves = cur.movesLeft;
      phase = cur.phase;
      stats = cur.stats;
      if (phase === 'result') break;
    }
    await sleep(320);
    await page.screenshot(join(probesDir, `${stamp}-sokoban3d-pwa-offline-play.png`));
    const final = await page.evalJson('(() => { const H = window.__sokoban; const app = document.getElementById("app"); return { errors: [...H.errors], quality: app.dataset.quality, vfit: app.dataset.vfit, audio: H.audioState(), renderInfo: H.renderInfo() }; })()');
    add('offline', '断网游玩：自动托管推箱推进（离线缓存 GLB / 音频可用）直至通关结算', (score > 0) && phase === 'result' && moves > 0, `phase=${phase} score=${score} par=${moves + 0} bgm=${final.audio?.currentMusic}`);
    add('offline', '离线游玩 ultra 后处理生效且取景 vfit=ok', final.quality === 'ultra' && stats?.postfx === true && stats?.postfxState?.flags?.bloom === true && final.vfit === 'ok', `quality=${final.quality} calls=${stats?.calls} tris=${stats?.triangles} flags=${JSON.stringify(stats?.postfxState?.flags ?? null)} vfit=${final.vfit}`);
    add('offline', '离线全程零应用错误', final.errors.length === 0 && page.exceptions.length === 0, JSON.stringify({ appErrors: final.errors, exceptions: page.exceptions.slice(0, 2) }));
    const realResourceErrors = page.loadingFailed.filter((e) => !/ERR_INTERNET_DISCONNECTED|ERR_NETWORK|ERR_FAILED/.test(e));
    add('runtime', '零未捕获异常 / 零 console error / 零资源加载失败（离线预期内网络错误除外）', page.consoleErrors.length === 0 && realResourceErrors.length === 0 && page.logErrors.length === 0, JSON.stringify({ consoleErrors: page.consoleErrors.slice(0, 2), loadingFailed: page.loadingFailed.slice(0, 2), logErrors: page.logErrors.slice(0, 2) }));

    await page.s('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => undefined);

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      generatedAt: new Date().toISOString(),
      suite: 'sokoban3d-pwa',
      version: appVersion,
      swVersion,
      cache: { key: online.key, entries: online.count, assets: assetList.length },
      offlineLoadMs,
      offlinePlay: { phase, score, movesLeft: moves },
      shots: [`${stamp}-sokoban3d-pwa-offline-menu.png`, `${stamp}-sokoban3d-pwa-offline-play.png`].map((f) => `docs/probes/${f}`),
      ok: failed === 0,
      passed,
      total: checks.length,
      checks,
    };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-sokoban3d-pwa.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[sokoban3d-pwa] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} offlineLoadMs=${offlineLoadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[sokoban3d-pwa] FATAL', error?.stack ?? error);
  process.exit(1);
});