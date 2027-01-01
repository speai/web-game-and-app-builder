#!/usr/bin/env node
// 0.25.0 旗舰 17 kart-lap（迷你卡丁 / Kart Lap）PWA 离线实测（npm run smoke:kart-lap:pwa）
// 真实用户路径（无 ?capture=1 / ?nosw=1）：注册 SW → 预缓存 22 GLB + 全部贴图音频 → 切离线 reload →
//   真实点击「开始比赛」→ 计时赛跑 4s → 自动完赛结算 → 返回菜单 → 真实点「杯赛」→ 开始 → 结算「下一站」→ 进入霓虹都市第 2 站。
// 产出：docs/probes/<date>-kart-lap-pwa.json + 截图。
// 用法：node scripts/smoke-kart-lap-pwa.mjs [--no-build] [--timeout-ms=200000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 200000;
const appDir = join(root, 'apps', 'kart-lap');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[kart-lap-pwa] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};
const SNAP = 'window.__kartLap.snapshot()';
const LEAK_RE = '/\\b(menu|hud|mode|track|res|pause|settings|toast|common|brand|count|state|cup|daily|drift)\\.[a-zA-Z]{2,}/';

async function main() {
  if (!noBuild) {
    console.log('[kart-lap-pwa] vite build apps/kart-lap …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  for (const f of ['index.html', 'sw.js', 'sw-assets.json', 'manifest.webmanifest']) {
    if (!existsSync(join(distDir, f))) throw new Error(`dist 缺少 ${f}`);
  }
  const swSource = readFileSync(join(distDir, 'sw.js'), 'utf8');
  const swVersion = swSource.match(/const VERSION = '([^']+)'/)?.[1] ?? null;
  const swAssets = JSON.parse(readFileSync(join(distDir, 'sw-assets.json'), 'utf8'));
  const assetList = Array.isArray(swAssets) ? swAssets : [];
  add('dist', 'sw.js VERSION 与版本一致（kart-lap-v<ver>）', swVersion === `kart-lap-v${appVersion}`, `swVersion=${swVersion}`);
  const need = ['kart.glb', 'palm.glb', 'neon-tower-a.glb', 'neon-tower-b.glb', 'snow-lodge.glb', 'snow-pine.glb', 'start-arch.glb', 'mountain.glb', 'beach-umbrella.glb'];
  add(
    'dist',
    'sw-assets.json 含全部 22 GLB / 12 张贴图（3 天空 + 3 横幅 + 3 路面 + 3 法线）/ 19 段音频（3 BGM + 16 SFX）/ 4 图标 / 2 启动屏（59 条）',
    assetList.length === 59 &&
      need.every((t) => assetList.some((a) => a === `./assets/models/${t}`)) &&
      assetList.filter((a) => /\/assets\/models\/[^/]+\.glb$/.test(a)).length === 22 &&
      assetList.filter((a) => /\/assets\/textures\/tex-kartlap-.*\.jpg$/.test(a)).length === 12 &&
      assetList.filter((a) => /\/assets\/audio\/.*\.mp3$/.test(a)).length === 19 &&
      assetList.some((a) => a.endsWith('splash-portrait.webp')) &&
      assetList.some((a) => a.endsWith('icons/icon-192.png')),
    `entries=${assetList.length} glb=${assetList.filter((a) => /\.glb$/.test(a)).length} tex=${assetList.filter((a) => /tex-kartlap-.*\.jpg$/.test(a)).length} mp3=${assetList.filter((a) => /\.mp3$/.test(a)).length}`,
  );

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-kart-pwa-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[kart-lap-pwa] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?governor=0`);
    await page.waitFor("window.__kartLap && window.__kartLap.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'app ready online');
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
      const key = keys.find((k) => k.startsWith('kart-lap-')) ?? keys[0] ?? null;
      let count = 0; const probe = {};
      if (key) {
        const cache = await caches.open(key);
        const reqs = await cache.keys();
        count = reqs.length;
        for (const tail of ['icons/icon-192.png', 'assets/models/kart.glb', 'assets/models/palm.glb', 'assets/models/neon-tower-a.glb', 'assets/models/snow-lodge.glb', 'assets/models/mountain.glb', 'assets/textures/tex-kartlap-sky-snow.jpg', 'assets/textures/tex-kartlap-road-coast.jpg', 'assets/textures/tex-kartlap-road-neon-normal.jpg', 'assets/audio/bgm-coast-breeze.mp3', 'assets/audio/sfx-drift.mp3', 'assets/ui/splash-portrait.webp']) {
          probe[tail] = reqs.some((r) => r.url.endsWith('/' + tail));
        }
      }
      const H = window.__kartLap; const s = H.snapshot(); const st = s.stats || {};
      return { sw: app.dataset.sw, manifestOk: app.dataset.manifestOk, controller: !!navigator.serviceWorker.controller, active: !!reg.active, scope: reg.scope, keys, key, count, probe, screen: s.screen, stats: { calls: st.calls, triangles: st.triangles, textures: st.textures, quality: st.quality, postfx: st.postfx, props: st.props }, tile: document.title, errors: [...H.errors] };
    })()`, { awaitPromise: true });
    add('sw', 'Service Worker 注册成功并接管页面', online.sw === '1' && online.active && online.controller, JSON.stringify({ active: online.active, controller: online.controller, scope: online.scope }));
    add('sw', 'Cache Storage 预缓存完整（缓存名 kart-lap-v<ver>、条目 ≥ 64：壳层 + 构建产物 + 22 GLB / 12 贴图 / 19 音频 / 图标 / 启动屏）', online.key === `kart-lap-v${appVersion}` && online.count >= 64 && Object.values(online.probe).every(Boolean), JSON.stringify({ key: online.key, count: online.count, probe: online.probe }));
    add('sw', 'manifest 自检通过（dataset.manifestOk=1）', online.manifestOk === '1', `manifestOk=${online.manifestOk}`);
    add('online', '联网首开主菜单正常（ultra 后处理 / ≥24 贴图 / 主菜单 3D 布景 / 零应用错误）', online.screen === 'menu' && online.stats?.quality === 'ultra' && online.stats?.postfx === true && online.stats?.textures >= 24 && online.stats?.triangles > 20000 && online.stats?.props >= 80 && online.errors.length === 0, `tris=${online.stats?.triangles} calls=${online.stats?.calls} tex=${online.stats?.textures} props=${online.stats?.props} q=${online.stats?.quality} errors=${online.errors.length}`);

    await page.s('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await sleep(250);
    const tReload = Date.now();
    await page.s('Page.reload', {}, undefined, 60000);
    await page.waitFor("window.__kartLap && window.__kartLap.ready === true && document.getElementById('app')?.dataset.phase === 'menu'", 60000, 'offline reload ready');
    const offlineLoadMs = Date.now() - tReload;
    await sleep(1100);
    const off0 = await page.evalJson(`(() => { const H = window.__kartLap; const app = document.getElementById('app'); const s = H.snapshot(); const st = s.stats || {}; return { screen: s.screen, controller: !!navigator.serviceWorker.controller, errors: [...H.errors], stats: { calls: st.calls, triangles: st.triangles, textures: st.textures, quality: st.quality, props: st.props, geometries: st.geometries }, title: document.querySelector('.kl-brand-title')?.textContent?.trim() ?? '', cards: document.querySelectorAll('.kl-menu [data-act=\"pick-track\"]').length, leak: ${LEAK_RE}.test(document.body.innerText) }; })()`);
    add('offline', '断网 reload：Service Worker 接管下仍能启动（主菜单就绪 / ultra / ≥24 贴图 / 22 GLB 布景就绪 / 标题「迷你卡丁」/ 无 i18n 泄漏）', off0.screen === 'menu' && off0.controller === true && off0.stats?.triangles > 20000 && off0.stats?.textures >= 24 && off0.stats?.quality === 'ultra' && off0.stats?.props >= 80 && off0.errors.length === 0 && !off0.leak && off0.title === '迷你卡丁' && off0.cards === 3, `loadMs=${offlineLoadMs} tris=${off0.stats?.triangles} calls=${off0.stats?.calls} tex=${off0.stats?.textures} props=${off0.stats?.props} controller=${off0.controller} leak=${off0.leak} title=${off0.title}`);
    await page.screenshot(join(probesDir, `${stamp}-kart-lap-pwa-offline-menu.png`));

    // 离线开局：真实点击「开始比赛」→ 金湾海岸计时赛
    await page.evaluate("document.querySelector('.kl-menu [data-act=\"start\"]')?.click()");
    await page.waitFor(`${SNAP}.screen === 'race'`, 15000, 'offline race');
    await page.waitFor(`${SNAP}.racePhase === 'racing'`, 10000, 'offline racing');
    await page.evaluate('window.__kartLap.setAuto(true)');
    await sleep(4300);
    const play = await page.evalJson(`(() => { const H = window.__kartLap; const s = H.snapshot(); const st = s.stats || {}; return { screen: s.screen, phase: s.phase, racePhase: s.racePhase, mode: s.mode, track: s.track, lap: s.lap, laps: s.laps, totalKarts: s.totalKarts, position: s.position, time: s.time, speed: s.speed, quality: st.quality, triangles: st.triangles, props: st.props, calls: st.calls, errors: [...H.errors] }; })()`);
    await page.screenshot(join(probesDir, `${stamp}-kart-lap-pwa-offline-race.png`));
    add('offline', '断网开局：真实点击「开始比赛」→ 金湾海岸计时赛倒计时后开跑（4.3s：lap 1/3 · 速度 > 15 · 计时 > 3.5 · ultra · 布景 ≥80 · 零错误）', play.screen === 'race' && play.phase === 'playing' && play.racePhase === 'racing' && play.mode === 'time' && play.track === 'coast' && play.lap === 1 && play.laps === 3 && play.totalKarts === 1 && play.position === 1 && play.time > 3.5 && play.speed > 15 && play.quality === 'ultra' && play.props >= 80 && play.triangles > 25000 && play.errors.length === 0, JSON.stringify(play));

    // 离线完赛结算
    await page.evaluate('window.__kartLap.setAuto(false)');
    await sleep(100);
    const fin = await page.evalJson(`(() => { const H = window.__kartLap; const s = H.autoFinish(); const el = document.querySelector('.kl-result'); const r = s.result || {}; return { screen: s.screen, r, title: document.querySelector('[data-res-title]')?.textContent?.trim() ?? '', pos: document.querySelector('[data-res-pos]')?.textContent?.trim() ?? '', acts: [...(el?.querySelectorAll('[data-res-actions] [data-act]') ?? [])].map((b) => b.dataset.act).join(','), save: s.save, errors: [...H.errors], leak: ${LEAK_RE}.test(document.body.innerText) }; })()`);
    await sleep(900);
    await page.screenshot(join(probesDir, `${stamp}-kart-lap-pwa-offline-result.png`));
    add('offline', '离线完赛：autoFinish → 计时赛结算 DOM（冲线 / 第 1 名 / 星级 1–3 / 动作 again·menu / 存档 plays ≥ 1 / 无泄漏 / 零错误）', fin.screen === 'result' && fin.r?.mode === 'time' && fin.r?.trackId === 'coast' && fin.r?.position === 1 && fin.r?.stars >= 1 && fin.r?.score > 0 && fin.title === '冲线！' && fin.pos.includes('第 1 名') && fin.acts === 'again,menu' && fin.save?.plays >= 1 && fin.save?.tracks >= 1 && fin.errors.length === 0 && fin.leak === false, JSON.stringify({ r: fin.r, title: fin.title, pos: fin.pos, acts: fin.acts, save: fin.save }));

    // 返回菜单 → 真实点杯赛 → 开始 → 结算「下一站」→ 霓虹都市第 2 站
    await page.evaluate("document.querySelector('[data-res-actions] [data-act=\"menu\"]')?.click()");
    await page.waitFor(`${SNAP}.screen === 'menu'`, 10000, 'offline menu');
    await sleep(650);
    await page.evaluate("document.querySelector('.kl-menu [data-act=\"pick-mode\"][data-mode=\"cup\"]')?.click()");
    await sleep(420);
    await page.evaluate("document.querySelector('.kl-menu [data-act=\"start\"]')?.click()");
    await page.waitFor(`${SNAP}.screen === 'race'`, 15000, 'offline cup race');
    await sleep(400);
    const cup1 = await page.evalJson(`(() => { const H = window.__kartLap; const s0 = H.snapshot(); const s = H.autoFinish(); const r = s.result || {}; return { start: { mode: s0.mode, track: s0.track, totalKarts: s0.totalKarts }, screen: s.screen, r, canNext: s.canNext, nextBtn: !!document.querySelector('.kl-result [data-res-actions] [data-act=\"next\"]') }; })()`);
    await sleep(800);
    await page.evaluate("document.querySelector('[data-res-actions] [data-act=\"next\"]')?.click()");
    await page.waitFor(`${SNAP}.track === 'neon' && ${SNAP}.screen === 'race'`, 16000, 'offline cup round2');
    await page.waitFor(`${SNAP}.racePhase === 'racing'`, 10000, 'offline cup round2 racing');
    await page.evaluate('window.__kartLap.setAuto(true)');
    await sleep(4200);
    const cup2 = await page.evalJson(`(() => { const H = window.__kartLap; const s = H.snapshot(); const st = s.stats || {}; return { mode: s.mode, track: s.track, totalKarts: s.totalKarts, lap: s.lap, speed: s.speed, time: s.time, quality: st.quality, triangles: st.triangles, tex: st.textures, errors: [...H.errors] }; })()`);
    await page.screenshot(join(probesDir, `${stamp}-kart-lap-pwa-offline-cup-neon.png`));
    add('offline', '离线杯赛：真实点「杯赛」→ 金湾海岸第 1 站（4 车）→ 结算「下一站」→ 点击进入霓虹都市第 2 站并开跑 4.2s（ultra / 新主题 GLB 与贴图均来自 SW 缓存 / 零错误）', cup1.start.mode === 'cup' && cup1.start.track === 'coast' && cup1.start.totalKarts === 4 && cup1.screen === 'result' && cup1.r?.cupRound === 0 && cup1.canNext === true && cup1.nextBtn === true && cup2.mode === 'cup' && cup2.track === 'neon' && cup2.totalKarts === 4 && cup2.lap === 1 && cup2.speed > 15 && cup2.time > 3.5 && cup2.quality === 'ultra' && cup2.triangles > 15000 && cup2.tex >= 20 && cup2.errors.length === 0, JSON.stringify({ cup1, cup2 }));

    add('offline', '离线全程零应用错误', cup2.errors.length === 0 && page.exceptions.length === 0, JSON.stringify({ appErrors: cup2.errors, exceptions: page.exceptions.slice(0, 2) }));
    const realResourceErrors = page.loadingFailed.filter((e) => !/ERR_INTERNET_DISCONNECTED|ERR_NETWORK|ERR_FAILED/.test(e));
    add('runtime', '零未捕获异常 / 零 console error / 零资源加载失败（离线预期内网络错误除外）', page.consoleErrors.length === 0 && realResourceErrors.length === 0 && page.logErrors.length === 0 && page.httpErrors.length === 0, JSON.stringify({ consoleErrors: page.consoleErrors.slice(0, 2), loadingFailed: page.loadingFailed.slice(0, 2), http: page.httpErrors.slice(0, 2), logErrors: page.logErrors.slice(0, 2) }));

    await page.s('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => undefined);

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      generatedAt: new Date().toISOString(),
      suite: 'kart-lap-pwa',
      version: appVersion,
      swVersion,
      cache: { key: online.key, entries: online.count, assets: assetList.length },
      offlineLoadMs,
      offlinePlay: { play, result: { stars: fin.r?.stars, score: fin.r?.score, bestLap: fin.r?.bestLap, totalTime: fin.r?.totalTime }, cup2: { track: cup2.track, lap: cup2.lap, calls: cup2.calls, triangles: cup2.triangles } },
      shots: [`${stamp}-kart-lap-pwa-offline-menu.png`, `${stamp}-kart-lap-pwa-offline-race.png`, `${stamp}-kart-lap-pwa-offline-result.png`, `${stamp}-kart-lap-pwa-offline-cup-neon.png`].map((f) => `docs/probes/${f}`),
      ok: failed === 0,
      passed,
      total: checks.length,
      checks,
    };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-kart-lap-pwa.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[kart-lap-pwa] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} offlineLoadMs=${offlineLoadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[kart-lap-pwa] FATAL', error?.stack ?? error);
  process.exit(2);
});