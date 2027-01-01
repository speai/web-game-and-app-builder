#!/usr/bin/env node
// 0.15.0 旗舰 09 cube-turn（方块转面 / Cube Turn 3D）PWA 离线实测（npm run smoke:cube-turn:pwa）
// 走真实用户路径（不带 ?probe=1 / ?nosw=1）：
//   1) 构建 apps/cube-turn → 静态服务 dist → 无头 Edge 390×844@2 打开首页
//   2) 等待 Service Worker 注册成功（dataset.sw=1）并接管页面（controller 非空）
//   3) 检查 Cache Storage：缓存名 cube-turn-v<ver>、条目数 ≥ 44（sw-assets.json 全部预缓存）、关键文件在缓存内
//   4) 切离线（Network.emulateNetworkConditions offline）→ reload → 仍能启动 3D 魔方、真实点面键转层、自动托管通关、零报错 + 截图
//   5) 恢复联网 → 报告 docs/probes/<date>-cube-turn-pwa.json
// 用法：node scripts/smoke-cube-turn-pwa.mjs [--no-build] [--timeout-ms=180000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 180000;
const appDir = join(root, 'apps', 'cube-turn');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[cube-turn-pwa] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[cube-turn-pwa] vite build apps/cube-turn …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  for (const f of ['index.html', 'sw.js', 'sw-assets.json', 'manifest.webmanifest']) {
    if (!existsSync(join(distDir, f))) throw new Error(`dist 缺少 ${f}`);
  }
  const swSource = readFileSync(join(distDir, 'sw.js'), 'utf8');
  const swVersion = swSource.match(/const VERSION = '([^']+)'/)?.[1] ?? null;
  const swAssets = JSON.parse(readFileSync(join(distDir, 'sw-assets.json'), 'utf8'));
  const assetList = Array.isArray(swAssets) ? swAssets : (swAssets.assets ?? swAssets.files ?? Object.keys(swAssets));
  add('dist', 'sw.js VERSION 与版本一致（cube-turn-v<ver>）', swVersion === `cube-turn-v${appVersion}`, `swVersion=${swVersion}`);
  add('dist', 'sw-assets.json 非空且含关键资产（10 GLB / 21 SFX + 3 BGM / 4 贴图 / 2 启动屏 / 图标）', assetList.length >= 44 && assetList.some((a) => /cubie\.glb$/.test(String(a))) && assetList.some((a) => /plinth-gold\.glb$/.test(String(a))) && assetList.some((a) => /bgm-gold\.mp3$/.test(String(a))) && assetList.some((a) => /tex-cube-gold\.jpg$/.test(String(a))) && assetList.some((a) => /click\.mp3$/.test(String(a))) && assetList.some((a) => /splash-portrait\.webp$/.test(String(a))), `entries=${assetList.length}`);

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-cube-turn-pwa-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[cube-turn-pwa] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?governor=0`);
    await page.waitFor('window.__cubeTurn && window.__cubeTurn.ready === true && document.getElementById("app")?.dataset.ready === "1"', 60000, 'app ready online');
    await page.waitFor("document.getElementById('app')?.dataset.sw === '1'", 15000, 'sw registered');
    await page.waitFor("document.getElementById('app')?.dataset.manifestOk === '1'", 8000, 'manifest ok').catch(() => undefined);
    await sleep(900);

    const online = await page.evalJson(`(async () => {
      const app = document.getElementById('app');
      const reg = await navigator.serviceWorker.ready;
      const keys = await caches.keys();
      const key = keys.find((k) => k.startsWith('cube-turn-')) ?? keys[0] ?? null;
      let count = 0; const probe = {};
      if (key) {
        const cache = await caches.open(key);
        const reqs = await cache.keys();
        count = reqs.length;
        for (const tail of ['icons/icon-192.png', 'assets/models/cubie.glb', 'assets/models/plinth-gold.glb', 'assets/audio/bgm/bgm-gold.mp3', 'assets/textures/tex-cube-gold.jpg']) {
          probe[tail] = reqs.some((r) => r.url.endsWith('/' + tail));
        }
      }
      const info = window.__cubeTurn.info();
      return { sw: app.dataset.sw, manifestOk: app.dataset.manifestOk, controller: !!navigator.serviceWorker.controller, active: !!reg.active, scope: reg.scope, keys, key, count, probe, phase: app.dataset.phase, calls: info.calls, triangles: info.triangles, cubies: info.cubies, stickers: info.stickers, vfit: app.dataset.vfit, errors: [...window.__cubeTurn.errors] };
    })()`, { awaitPromise: true });
    add('sw', 'Service Worker 注册成功并接管页面', online.sw === '1' && online.active && online.controller, JSON.stringify({ active: online.active, controller: online.controller, scope: online.scope }));
    add('sw', 'Cache Storage 预缓存完整（缓存名 cube-turn-v<ver>、条目 ≥ 44、关键资产在缓存内）', online.key === `cube-turn-v${appVersion}` && online.count >= 44 && Object.values(online.probe).every(Boolean), JSON.stringify({ key: online.key, count: online.count, probe: online.probe }));
    add('sw', 'manifest 自检通过（dataset.manifestOk=1）', online.manifestOk === '1', `manifestOk=${online.manifestOk}`);
    add('online', '联网首开主菜单正常（26 颗方块 / 54 张贴纸 / 3D 场景已渲染、取景 ok）、零应用错误', online.phase === 'menu' && online.cubies === 26 && online.stickers === 54 && online.triangles > 10000 && online.vfit === 'ok' && online.errors.length === 0, `tris=${online.triangles} calls=${online.calls} cubies=${online.cubies} stickers=${online.stickers} vfit=${online.vfit} errors=${online.errors.length}`);

    // 切离线 → reload
    await page.s('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await sleep(250);
    const tReload = Date.now();
    await page.s('Page.reload', {}, undefined, 60000);
    await page.waitFor('window.__cubeTurn && window.__cubeTurn.ready === true && document.getElementById("app")?.dataset.phase === "menu"', 45000, 'offline reload ready');
    const offlineLoadMs = Date.now() - tReload;
    await sleep(800);
    const off0 = await page.evalJson(`(() => { const H = window.__cubeTurn; const info = H.info(); const app = document.getElementById('app'); return { phase: app.dataset.phase, controller: !!navigator.serviceWorker.controller, errors: [...H.errors], calls: info.calls, triangles: info.triangles, vfit: app.dataset.vfit, leak: /\\b(menu|hud|pause|result|settings|howto|toast|popup|boot|mode|theme|btn|sheet)\.[a-zA-Z]+/.test(document.body.innerText) }; })()`);
    add('offline', '断网 reload：Service Worker 接管下仍能启动（主菜单就绪、3D 魔方取景 ok、无 i18n 泄漏）', off0.phase === 'menu' && off0.controller === true && off0.triangles > 10000 && off0.errors.length === 0 && !off0.leak && off0.vfit === 'ok', `loadMs=${offlineLoadMs} tris=${off0.triangles} calls=${off0.calls} controller=${off0.controller} vfit=${off0.vfit} leak=${off0.leak}`);
    await page.screenshot(join(probesDir, `${stamp}-cube-turn-pwa-offline-menu.png`));

    // 离线开局：真实点击模式卡 → 跳过倒计时 → 等打乱完成 → 真实点击面键转一层 → 自动托管通关
    await page.evaluate("window.__cubeTurn.setOptions({ quality: 'ultra' })");
    await sleep(420);
    await page.evaluate("document.querySelector('.ct-menu [data-action=\"start\"][data-mode=\"timed\"]')?.click()");
    await page.waitFor("['countdown','playing'].includes(document.getElementById('app').dataset.phase)", 6000, 'offline countdown/playing');
    await page.evaluate('window.__cubeTurn.skipCountdown()');
    await page.waitFor("(() => { const s = window.__cubeTurn.getState(); return !!s && s.phase === 'playing' && s.scrambleLeft === 0; })()", 12000, 'scramble done');
    await sleep(300);
    // 真实按钮点「前」转一层
    const beforeMoves = await page.evalJson('window.__cubeTurn.getState().moves');
    await page.evaluate("document.querySelector('#controls .ct-face[data-face=\"F\"]').click()");
    await sleep(420);
    await page.evaluate('window.__cubeTurn.finishAnimations()');
    await sleep(200);
    const afterMoves = await page.evalJson('window.__cubeTurn.getState().moves');
    await page.screenshot(join(probesDir, `${stamp}-cube-turn-pwa-offline-play.png`));

    // 自动托管通关（真实内核 + 3D 转层动画）
    await page.evaluate('window.__cubeTurn.autoInput(true)');
    let solved = false;
    for (let i = 0; i < 160; i += 1) {
      await sleep(250);
      const ph = await page.evaluate('document.getElementById("app").dataset.phase');
      if (ph === 'result') { solved = true; break; }
    }
    await sleep(650);
    const final = await page.evalJson('(() => { const H = window.__cubeTurn; const app = document.getElementById("app"); const res = H.lastResult(); const info = H.info(); return { errors: [...H.errors], quality: app.dataset.quality, vfit: app.dataset.vfit, frameOk: H.frameReport()?.ok === true, calls: info.calls, tris: info.triangles, res, audio: H.audioState(), bests: H.bests() }; })()');
    add('offline', '断网游玩：真实点模式卡开局 → 打乱完成 → 真实点「前」面键转一层（步数 +1）→ 自动托管真实通关', solved === true && afterMoves === beforeMoves + 1 && final.res?.cleared === true && final.res?.score >= 900 && final.res?.rating >= 1 && final.bests?.timed?.score >= final.res?.score, `moves ${beforeMoves}→${afterMoves} cleared=${final.res?.cleared} score=${final.res?.score} rating=${final.res?.rating} best=${final.bests?.timed?.score}`);
    add('offline', '离线游玩 ultra 后处理生效、draw calls ≤ 140 且取景 ok（结算态 frame.ok）', final.quality === 'ultra' && final.calls <= 140 && final.vfit === 'ok' && final.frameOk === true, `quality=${final.quality} calls=${final.calls} tris=${final.tris} vfit=${final.vfit} frameOk=${final.frameOk}`);
    add('offline', '离线全程零应用错误', final.errors.length === 0 && page.exceptions.length === 0, JSON.stringify({ appErrors: final.errors, exceptions: page.exceptions.slice(0, 2) }));
    const realResourceErrors = page.loadingFailed.filter((e) => !/ERR_INTERNET_DISCONNECTED|ERR_NETWORK|ERR_FAILED/.test(e));
    add('runtime', '零未捕获异常 / 零 console error / 零资源加载失败（离线预期内网络错误除外）', page.consoleErrors.length === 0 && realResourceErrors.length === 0 && page.logErrors.length === 0, JSON.stringify({ consoleErrors: page.consoleErrors.slice(0, 2), loadingFailed: page.loadingFailed.slice(0, 2), logErrors: page.logErrors.slice(0, 2) }));

    await page.s('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => undefined);

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      generatedAt: new Date().toISOString(),
      suite: 'cube-turn-pwa',
      version: appVersion,
      swVersion,
      cache: { key: online.key, entries: online.count, assets: assetList.length },
      offlineLoadMs,
      offlinePlay: { score: final.res?.score, rating: final.res?.rating, calls: final.calls, triangles: final.tris },
      shots: [`${stamp}-cube-turn-pwa-offline-menu.png`, `${stamp}-cube-turn-pwa-offline-play.png`].map((f) => `docs/probes/${f}`),
      ok: failed === 0,
      passed,
      total: checks.length,
      checks,
    };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-cube-turn-pwa.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[cube-turn-pwa] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} offlineLoadMs=${offlineLoadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[cube-turn-pwa] FATAL', error?.stack ?? error);
  process.exit(1);
});