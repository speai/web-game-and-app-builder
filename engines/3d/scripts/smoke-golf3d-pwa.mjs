#!/usr/bin/env node
// 0.22.0 旗舰 14 golf3d（迷你高尔夫 / Mini Golf 3D）PWA 离线实测（npm run smoke:golf3d:pwa）
// 真实用户路径（无 ?capture=1 / ?nosw=1）：注册 SW → 预缓存完整 → 切离线 reload → 真实点击开始 18 洞巡回 → 拖动瞄准 / 提示 / 出杆 → 结算。
// 产出：docs/probes/<date>-golf3d-pwa.json + 截图。
// 用法：node scripts/smoke-golf3d-pwa.mjs [--no-build] [--timeout-ms=180000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 180000;
const appDir = join(root, 'apps', 'golf3d');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[golf3d-pwa] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[golf3d-pwa] vite build apps/golf3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  for (const f of ['index.html', 'sw.js', 'sw-assets.json', 'manifest.webmanifest']) {
    if (!existsSync(join(distDir, f))) throw new Error(`dist 缺少 ${f}`);
  }
  const swSource = readFileSync(join(distDir, 'sw.js'), 'utf8');
  const swVersion = swSource.match(/const VERSION = '([^']+)'/)?.[1] ?? null;
  const swAssets = JSON.parse(readFileSync(join(distDir, 'sw-assets.json'), 'utf8'));
  const assetList = Array.isArray(swAssets) ? swAssets : (swAssets.assets ?? swAssets.files ?? Object.keys(swAssets));
  add('dist', 'sw.js VERSION 与版本一致（golf3d-v<ver>）', swVersion === `golf3d-v${appVersion}`, `swVersion=${swVersion}`);
  add(
    'dist',
    'sw-assets.json 非空且含关键资产（14 GLB / 25 张世界贴图 + 球法线 / 3 BGM + 16 SFX / 启动屏 / 图标）',
    assetList.length >= 60 &&
      ['ball.glb', 'boost.glb', 'bumper.glb', 'corner.glb', 'cup-flag.glb', 'env-garden.glb', 'env-island.glb', 'env-space.glb', 'green.glb', 'mover.glb', 'putter.glb', 'rail.glb', 'trophy.glb', 'windmill.glb'].every((t) => assetList.some((a) => String(a).endsWith('/' + t))) &&
      assetList.some((a) => /tex-golf3d-garden-fairway\.jpg$/.test(String(a))) &&
      assetList.some((a) => /tex-golf3d-space-rail-normal\.jpg$/.test(String(a))) &&
      assetList.some((a) => /golf-ball-normal\.jpg$/.test(String(a))) &&
      assetList.some((a) => /bgm-garden\.mp3$/.test(String(a))) &&
      assetList.some((a) => /sfx-putt\.mp3$/.test(String(a))) &&
      assetList.some((a) => /splash-portrait\.webp$/.test(String(a))),
    `entries=${assetList.length}`,
  );

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-golf-pwa-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[golf3d-pwa] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?governor=0`);
    await page.waitFor("window.__golf3d && window.__golf3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 90000, 'app ready online');
    await page.waitFor("document.getElementById('app')?.dataset.sw === '1'", 20000, 'sw registered');
    await page.waitFor("document.getElementById('app')?.dataset.manifestOk === '1'", 8000, 'manifest ok').catch(() => undefined);
    await sleep(900);

    const online = await page.evalJson(`(async () => {
      const app = document.getElementById('app');
      const reg = await navigator.serviceWorker.ready;
      const keys = await caches.keys();
      const key = keys.find((k) => k.startsWith('golf3d-')) ?? keys[0] ?? null;
      let count = 0; const probe = {};
      if (key) {
        const cache = await caches.open(key);
        const reqs = await cache.keys();
        count = reqs.length;
        for (const tail of ['icons/icon-192.png', 'assets/models/green.glb', 'assets/models/env-garden.glb', 'assets/textures/tex-golf3d-garden-fairway.jpg', 'assets/textures/golf-ball-normal.jpg', 'assets/audio/bgm-garden.mp3', 'assets/audio/sfx-putt.mp3', 'assets/ui/splash-portrait.webp']) {
          probe[tail] = reqs.some((r) => r.url.endsWith('/' + tail));
        }
      }
      const H = window.__golf3d; const st = H.stageStats(); const si = H.sceneInfo();
      return { sw: app.dataset.sw, manifestOk: app.dataset.manifestOk, controller: !!navigator.serviceWorker.controller, active: !!reg.active, scope: reg.scope, keys, key, count, probe, phase: app.dataset.phase, stats: { calls: st.calls, triangles: st.triangles, textures: st.textures }, scene: si, vfit: app.dataset.vfit, errors: [...H.errors] };
    })()`, { awaitPromise: true });
    add('sw', 'Service Worker 注册成功并接管页面', online.sw === '1' && online.active && online.controller, JSON.stringify({ active: online.active, controller: online.controller, scope: online.scope }));
    add('sw', 'Cache Storage 预缓存完整（缓存名 golf3d-v<ver>、条目 ≥ 72，含壳层 + 构建产物 + 67 项原创资产）', online.key === `golf3d-v${appVersion}` && online.count >= 72 && Object.values(online.probe).every(Boolean), JSON.stringify({ key: online.key, count: online.count, probe: online.probe }));
    add('sw', 'manifest 自检通过（dataset.manifestOk=1）', online.manifestOk === '1', `manifestOk=${online.manifestOk}`);
    add('online', '联网首开主菜单正常（14 GLB / 25 张贴图绑定 / 取景 ok）、零应用错误', online.phase === 'menu' && online.scene?.texturesBound >= 25 && online.stats?.triangles > 20000 && online.vfit === 'ok' && online.errors.length === 0, `tris=${online.stats?.triangles} calls=${online.stats?.calls} tex=${online.stats?.textures} bound=${online.scene?.texturesBound} vfit=${online.vfit} errors=${online.errors.length}`);

    await page.s('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await sleep(250);
    const tReload = Date.now();
    await page.s('Page.reload', {}, undefined, 60000);
    await page.waitFor("window.__golf3d && window.__golf3d.ready === true && document.getElementById('app')?.dataset.phase === 'menu'", 50000, 'offline reload ready');
    const offlineLoadMs = Date.now() - tReload;
    await sleep(900);
    const off0 = await page.evalJson(`(() => { const H = window.__golf3d; const app = document.getElementById('app'); const st = H.stageStats(); const si = H.sceneInfo(); return { phase: app.dataset.phase, controller: !!navigator.serviceWorker.controller, errors: [...H.errors], stats: { calls: st.calls, triangles: st.triangles, textures: st.textures }, scene: si, vfit: app.dataset.vfit, leak: /\\b(menu|hud|pause|result|settings|howto|toast|credit|world|mode|btn|golf)\\.[a-zA-Z]+/.test(document.body.innerText) }; })()`);
    add('offline', '断网 reload：Service Worker 接管下仍能启动（主菜单就绪、球道取景 ok、无 i18n 泄漏）', off0.phase === 'menu' && off0.controller === true && off0.stats?.triangles > 20000 && off0.errors.length === 0 && !off0.leak && off0.vfit === 'ok', `loadMs=${offlineLoadMs} tris=${off0.stats?.triangles} calls=${off0.stats?.calls} controller=${off0.controller} vfit=${off0.vfit} leak=${off0.leak}`);
    await page.screenshot(join(probesDir, `${stamp}-golf3d-pwa-offline-menu.png`));

    // 离线开局：真实点击 18 洞巡回 CTA → 真实拖动瞄准 → 真实点击提示 → 真实点击出杆
    await page.evaluate("document.querySelector('.golf-menu-deck .golf-cta[data-val=\"tour\"]')?.click()");
    await page.waitFor("document.getElementById('app')?.dataset.phase === 'playing' && window.__golf3d.getState().appPhase === 'playing'", 9000, 'offline play');
    await sleep(700);
    const play = await page.evalJson(`(() => { const H = window.__golf3d; const s = H.getState(); const si = H.sceneInfo(); const st = H.stageStats(); return { mode: s.mode, world: s.world, holeId: s.holeId, holesTotal: s.holesTotal, strokes: s.strokes, merged: si.mergedStatic, holeObjects: si.holeObjects, calls: st.calls, triangles: st.triangles, texturesBound: si.texturesBound, vfit: document.getElementById('app').dataset.vfit, errors: [...H.errors] }; })()`);
    await page.screenshot(join(probesDir, `${stamp}-golf3d-pwa-offline-play.png`));
    const ballP = await page.evalJson('window.__golf3d.hittestBall()');
    const hole0 = await page.evalJson('window.__golf3d.holeInfo()');
    const pB = await page.evalJson(`window.__golf3d.projectPoint(${hole0.tee.x + 1.3}, ${hole0.tee.z - 1.2})`);
    await page.s('Input.dispatchMouseEvent', { type: 'mouseMoved', x: ballP.x, y: ballP.y });
    await page.s('Input.dispatchMouseEvent', { type: 'mousePressed', x: ballP.x, y: ballP.y, button: 'left', clickCount: 1 });
    for (let i = 1; i <= 6; i += 1) {
      await page.s('Input.dispatchMouseEvent', { type: 'mouseMoved', x: ballP.x + ((pB.x - ballP.x) * i) / 6, y: ballP.y + ((pB.y - ballP.y) * i) / 6, button: 'left', buttons: 1 });
      await sleep(16);
    }
    await page.s('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pB.x, y: pB.y, button: 'left', clickCount: 1 });
    await sleep(220);
    const aimed = await page.evalJson('window.__golf3d.getState().aimAngle');
    await page.evaluate("document.querySelector('[data-act=\"hint\"]')?.click()");
    await sleep(260);
    const hinted = await page.evalJson("(() => { const s = window.__golf3d.getState(); return { angle: s.aimAngle, power: s.power, previewLen: window.__golf3d.aimPreview()?.path?.length ?? 0 }; })()");
    await page.evaluate("document.querySelector('[data-act=\"shoot\"]')?.click()");
    await sleep(280);
    const shotStarted = await page.evalJson("(() => { const s = window.__golf3d.getState(); return { shotsFired: s.shotsFired, strokes: s.strokes, disabled: document.querySelector('[data-act=\"shoot\"]')?.disabled ?? null }; })()");
    let t1 = Date.now();
    while (Date.now() - t1 < 16000) {
      const ready = await page.evaluate("document.getElementById('app').dataset.rolling === '0' && window.__golf3d.getState().shotsFired >= 1 && window.__golf3d.getState().phase !== 'rolling'");
      if (ready) break;
      await sleep(120);
    }
    const shotSettled = await page.evalJson("(() => { const s = window.__golf3d.getState(); return { shotsFired: s.shotsFired, strokes: s.strokes, holeNumber: s.holeNumber, phase: s.phase, errors: window.__golf3d.errors.length }; })()");
    await page.screenshot(join(probesDir, `${stamp}-golf3d-pwa-offline-after-shot.png`));

    await page.evaluate("window.__golf3d.skipToResult()");
    await page.waitFor("!!document.querySelector('.golf-modal-result')", 6000, 'result modal');
    await sleep(500);
    await page.screenshot(join(probesDir, `${stamp}-golf3d-pwa-offline-result.png`));
    const final = await page.evalJson(`(() => { const H = window.__golf3d; const app = document.getElementById('app'); const st = H.stageStats(); const s = H.getState(); return { errors: [...H.errors], quality: app.dataset.quality, vfit: app.dataset.vfit, phase: app.dataset.phase, result: app.dataset.result, score: s.result?.score ?? 0, stars: s.result?.stars ?? 0, won: s.result?.won ?? null, sheet: !!document.querySelector('.golf-modal-result'), again: !!document.querySelector('.golf-modal-result [data-act=\"restart\"]'), stats: { calls: st.calls, triangles: st.triangles, textures: st.textures }, wl: H.whitelabel() }; })()`);
    add('offline', '断网游玩：真实点击「18 洞巡回」进入花园第 1 洞（25 贴图绑定 / 静景合批 / 球道对象重建 / 取景 ok）', play.mode === 'tour' && play.world === 'garden' && play.holeId === 'garden-1' && play.holesTotal === 18 && play.merged > 0 && play.holeObjects > 0 && play.texturesBound >= 25 && play.vfit === 'ok' && play.errors.length === 0, `hole=${play.holeId} merged=${play.merged} holeObjects=${play.holeObjects} bound=${play.texturesBound} calls=${play.calls} tris=${play.triangles}`);
    add('offline', '离线拖动瞄准 + 提示 + 出杆：指针拖动改变瞄准角，提示给出球路并写入力度，出杆消耗杆数并完成物理结算', Number.isFinite(aimed) && hinted.previewLen > 2 && shotStarted.shotsFired >= 1 && shotSettled.shotsFired >= 1 && shotSettled.strokes >= 1 && shotSettled.errors === 0, JSON.stringify({ aimed: Number(aimed.toFixed(3)), previewLen: hinted.previewLen, shotStarted, shotSettled }));
    add('offline', '离线巡回结算：结算弹层弹出（星级 / 得分 / 再来一局）、ultra 后处理生效', final.sheet === true && final.again === true && final.score > 0 && final.stars >= 1 && (final.result === 'win' || final.result === 'lose') && final.quality === 'ultra', `score=${final.score} stars=${final.stars} result=${final.result} quality=${final.quality}`);
    add('offline', '离线全程零应用错误、取景 ok', final.errors.length === 0 && page.exceptions.length === 0 && final.vfit === 'ok', JSON.stringify({ appErrors: final.errors, exceptions: page.exceptions.slice(0, 2), vfit: final.vfit }));
    const realResourceErrors = page.loadingFailed.filter((e) => !/ERR_INTERNET_DISCONNECTED|ERR_NETWORK|ERR_FAILED/.test(e));
    add('runtime', '零未捕获异常 / 零 console error / 零资源加载失败（离线预期内网络错误除外）', page.consoleErrors.length === 0 && realResourceErrors.length === 0 && page.logErrors.length === 0, JSON.stringify({ consoleErrors: page.consoleErrors.slice(0, 2), loadingFailed: page.loadingFailed.slice(0, 2), logErrors: page.logErrors.slice(0, 2) }));

    await page.s('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => undefined);

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      generatedAt: new Date().toISOString(),
      suite: 'golf3d-pwa',
      version: appVersion,
      swVersion,
      cache: { key: online.key, entries: online.count, assets: assetList.length },
      offlineLoadMs,
      offlinePlay: { play, shotSettled, result: { score: final.score, stars: final.stars, result: final.result }, calls: final.stats.calls, triangles: final.stats.triangles },
      shots: [`${stamp}-golf3d-pwa-offline-menu.png`, `${stamp}-golf3d-pwa-offline-play.png`, `${stamp}-golf3d-pwa-offline-after-shot.png`, `${stamp}-golf3d-pwa-offline-result.png`].map((f) => `docs/probes/${f}`),
      ok: failed === 0,
      passed,
      total: checks.length,
      checks,
    };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-golf3d-pwa.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[golf3d-pwa] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} offlineLoadMs=${offlineLoadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[golf3d-pwa] FATAL', error?.stack ?? error);
  process.exit(2);
});