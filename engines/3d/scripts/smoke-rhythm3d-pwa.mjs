#!/usr/bin/env node
// 0.23.0 旗舰 15 rhythm3d（立体音轨 / Beat Lane）PWA 离线实测（npm run smoke:rhythm3d:pwa）
// 真实用户路径（无 ?capture=1 / ?nosw=1）：注册 SW → 预缓存完整 → 切离线 reload → 真实点击开始曲目挑战 → 真实点击暂停 / 继续 → 托管连击 → 结算。
// 产出：docs/probes/<date>-rhythm3d-pwa.json + 截图。
// 用法：node scripts/smoke-rhythm3d-pwa.mjs [--no-build] [--timeout-ms=180000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 180000;
const appDir = join(root, 'apps', 'rhythm3d');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[rhythm3d-pwa] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[rhythm3d-pwa] vite build apps/rhythm3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  for (const f of ['index.html', 'sw.js', 'sw-assets.json', 'manifest.webmanifest']) {
    if (!existsSync(join(distDir, f))) throw new Error(`dist 缺少 ${f}`);
  }
  const swSource = readFileSync(join(distDir, 'sw.js'), 'utf8');
  const swVersion = swSource.match(/const VERSION = '([^']+)'/)?.[1] ?? null;
  const swAssets = JSON.parse(readFileSync(join(distDir, 'sw-assets.json'), 'utf8'));
  const assetList = Array.isArray(swAssets) ? swAssets : (swAssets.assets ?? swAssets.files ?? Object.keys(swAssets));
  add('dist', 'sw.js VERSION 与版本一致（rhythm3d-v<ver>）', swVersion === `rhythm3d-v${appVersion}`, `swVersion=${swVersion}`);
  const needModels = ['stage.glb', 'lane.glb', 'judge-line.glb', 'note.glb', 'gold-note.glb', 'speaker.glb', 'truss.glb', 'eq-bar.glb', 'ring.glb', 'trophy.glb', 'env-neon.glb', 'env-cyber.glb', 'env-cosmic.glb'];
  add(
    'dist',
    'sw-assets.json 非空且含关键资产（13 GLB / 21 张贴图（含主题主视觉）/ 3 BGM + 16 SFX / 启动屏 / 图标）',
    assetList.length >= 55 &&
      needModels.every((t) => assetList.some((a) => String(a).endsWith('/' + t))) &&
      assetList.some((a) => /tex-rhythm3d-neon-floor\.jpg$/.test(String(a))) &&
      assetList.some((a) => /tex-rhythm3d-cyber-lane-normal\.jpg$/.test(String(a))) &&
      assetList.some((a) => /tex-rhythm3d-art-cosmic\.jpg$/.test(String(a))) &&
      assetList.filter((a) => /\/assets\/textures\/tex-rhythm3d-.*\.jpg$/.test(String(a))).length === 21 &&
      assetList.some((a) => /bgm-neon-pulse\.mp3$/.test(String(a))) &&
      assetList.some((a) => /bgm-cyber-drift\.mp3$/.test(String(a))) &&
      assetList.some((a) => /bgm-starlight-rush\.mp3$/.test(String(a))) &&
      assetList.some((a) => /sfx-hit-perfect\.mp3$/.test(String(a))) &&
      assetList.some((a) => /splash-portrait\.webp$/.test(String(a))) &&
      assetList.some((a) => /icons\/icon-192\.png$/.test(String(a))),
    `entries=${assetList.length}`,
  );

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-rhythm-pwa-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[rhythm3d-pwa] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?governor=0`);
    await page.waitFor("window.__rhythm3d && window.__rhythm3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 90000, 'app ready online');
    await page.waitFor("document.getElementById('app')?.dataset.sw === '1'", 20000, 'sw registered');
    await page.waitFor("!!navigator.serviceWorker.controller", 10000, 'sw controller').catch(() => undefined);
    await page.waitFor("document.getElementById('app')?.dataset.manifestOk === '1'", 8000, 'manifest ok').catch(() => undefined);
    await sleep(900);

    const online = await page.evalJson(`(async () => {
      const app = document.getElementById('app');
      const reg = await navigator.serviceWorker.ready;
      const keys = await caches.keys();
      const key = keys.find((k) => k.startsWith('rhythm3d-')) ?? keys[0] ?? null;
      let count = 0; const probe = {};
      if (key) {
        const cache = await caches.open(key);
        const reqs = await cache.keys();
        count = reqs.length;
        for (const tail of ['icons/icon-192.png', 'assets/models/stage.glb', 'assets/models/env-neon.glb', 'assets/textures/tex-rhythm3d-neon-floor.jpg', 'assets/textures/tex-rhythm3d-art-cosmic.jpg', 'assets/audio/bgm-neon-pulse.mp3', 'assets/audio/sfx-hit-perfect.mp3', 'assets/ui/splash-portrait.webp']) {
          probe[tail] = reqs.some((r) => r.url.endsWith('/' + tail));
        }
      }
      const H = window.__rhythm3d; const s = H.getState(); const sc = s.scene || {};
      return { sw: app.dataset.sw, manifestOk: app.dataset.manifestOk, controller: !!navigator.serviceWorker.controller, active: !!reg.active, scope: reg.scope, keys, key, count, probe, phase: app.dataset.phase, stats: { calls: sc.calls, triangles: sc.triangles, texturesTotal: sc.texturesTotal, eqBars: sc.eqBars }, vfit: app.dataset.vfit, errors: [...H.errors] };
    })()`, { awaitPromise: true });
    add('sw', 'Service Worker 注册成功并接管页面', online.sw === '1' && online.active && online.controller, JSON.stringify({ active: online.active, controller: online.controller, scope: online.scope }));
    add('sw', 'Cache Storage 预缓存完整（缓存名 rhythm3d-v<ver>、条目 ≥ 64，含壳层 + 构建产物 + 59 项原创资产）', online.key === `rhythm3d-v${appVersion}` && online.count >= 64 && Object.values(online.probe).every(Boolean), JSON.stringify({ key: online.key, count: online.count, probe: online.probe }));
    add('sw', 'manifest 自检通过（dataset.manifestOk=1）', online.manifestOk === '1', `manifestOk=${online.manifestOk}`);
    add('online', '联网首开主菜单正常（21 张贴图绑定 / 8 根均衡器光柱 / 三轨场景 / 取景 menu）、零应用错误', online.phase === 'menu' && online.stats?.texturesTotal >= 21 && online.stats?.triangles > 10000 && online.stats?.eqBars === 8 && online.errors.length === 0, `tris=${online.stats?.triangles} calls=${online.stats?.calls} tex=${online.stats?.texturesTotal} eq=${online.stats?.eqBars} vfit=${online.vfit} errors=${online.errors.length}`);

    await page.s('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await sleep(250);
    const tReload = Date.now();
    await page.s('Page.reload', {}, undefined, 60000);
    await page.waitFor("window.__rhythm3d && window.__rhythm3d.ready === true && document.getElementById('app')?.dataset.phase === 'menu'", 50000, 'offline reload ready');
    const offlineLoadMs = Date.now() - tReload;
    await sleep(900);
    const off0 = await page.evalJson(`(() => { const H = window.__rhythm3d; const app = document.getElementById('app'); const s = H.getState(); const sc = s.scene || {}; return { phase: app.dataset.phase, controller: !!navigator.serviceWorker.controller, errors: [...H.errors], stats: { calls: sc.calls, triangles: sc.triangles, texturesTotal: sc.texturesTotal, eqBars: sc.eqBars }, vfit: app.dataset.vfit, title: document.querySelector('.brand-title')?.textContent?.trim() ?? '', leak: /\\b(menu|hud|judge|mode|result|settings|howto|toast|common|brand|diff|pause|boot|song|countdown)\\.[a-zA-Z]+/.test(document.body.innerText) }; })()`);
    add('offline', '断网 reload：Service Worker 接管下仍能启动（主菜单就绪、21 张贴图 / 三轨场景、无 i18n 泄漏）', off0.phase === 'menu' && off0.controller === true && off0.stats?.triangles > 10000 && off0.stats?.texturesTotal >= 21 && off0.errors.length === 0 && !off0.leak && off0.title === '立体音轨' && off0.vfit === 'menu', `loadMs=${offlineLoadMs} tris=${off0.stats?.triangles} calls=${off0.stats?.calls} controller=${off0.controller} vfit=${off0.vfit} leak=${off0.leak}`);
    await page.screenshot(join(probesDir, `${stamp}-rhythm3d-pwa-offline-menu.png`));

    // 离线开局：真实点击「开始演奏」→ 倒计时 → 自动进演奏 → 托管连击
    await page.evaluate("document.querySelector('.r-menu [data-act=\"start\"]')?.click()");
    await page.waitFor("document.getElementById('app')?.dataset.phase === 'playing'", 9000, 'offline play');
    await sleep(500);
    const play = await page.evalJson(`(() => { const H = window.__rhythm3d; const s = H.getState(); const ds = document.getElementById('app').dataset; const sc = s.scene || {}; return { mode: s.mode, song: s.songId, theme: s.theme, runPhase: s.runPhase, totalNotes: s.totalNotes, bpm: s.bpm, dsSong: ds.song, dsMode: ds.mode, calls: sc.calls, triangles: sc.triangles, chartNotes: sc.chartNotes, vfit: ds.vfit, errors: [...H.errors] }; })()`);
    add('offline', '断网开局：真实点击「开始演奏」进入曲目挑战（霓虹脉冲 / 128 BPM / 232 音符 / 霓虹夜店主题）', play.mode === 'stage' && play.song === 'neon-pulse' && play.theme === 'neon' && play.dsSong === 'neon-pulse' && play.dsMode === 'stage' && play.totalNotes === 232 && play.bpm === 128 && play.chartNotes === 232 && play.errors.length === 0, JSON.stringify(play));
    await page.screenshot(join(probesDir, `${stamp}-rhythm3d-pwa-offline-countdown.png`));

    await page.evaluate('window.__rhythm3d.advance()');
    await page.evaluate('window.__rhythm3d.setAutoPlay(true)');
    await page.evaluate('window.__rhythm3d.seekTo(5600)');
    const tPlay = Date.now();
    let scored = null;
    while (Date.now() - tPlay < 18000) {
      scored = await page.evalJson("(() => { const H = window.__rhythm3d; const s = H.getState(); const ds = document.getElementById('app').dataset; return { judged: s.judged, score: s.score, combo: s.combo, accuracy: s.accuracy, counts: s.counts, hudScore: document.getElementById('hud-score')?.textContent?.trim(), hudCombo: document.getElementById('hud-combo')?.textContent?.trim(), vfit: ds.vfit, layout: s.layout ? s.layout.ok : false }; })()");
      if (scored.judged >= 8) break;
      await sleep(120);
    }
    await page.screenshot(join(probesDir, `${stamp}-rhythm3d-pwa-offline-play.png`));
    add('offline', '断网游玩：托管连击 ≥8 音符全完美、得分 / 连击 / HUD 同步、取景 ok', scored && scored.judged >= 8 && scored.score > 0 && scored.combo >= 8 && scored.accuracy >= 0.9999 && scored.counts?.miss === 0 && scored.hudScore !== '0' && scored.vfit === 'ok' && scored.layout === true, JSON.stringify(scored));

    // 真实点击暂停 → 暂停弹层 → 继续
    await page.evaluate('window.__rhythm3d.setAutoPlay(false)');
    await page.evaluate("document.querySelector('.r-hud [data-act=\"pause\"]')?.click()");
    await sleep(320);
    const pz = await page.evalJson("(() => { const ds = document.getElementById('app').dataset; const ui = document.getElementById('ui').dataset; return { phase: ds.phase, modal: ui.modal ?? null, hasResume: !!document.querySelector('#r-modal [data-act=\"resume\"]') }; })()");
    await page.screenshot(join(probesDir, `${stamp}-rhythm3d-pwa-offline-pause.png`));
    await page.evaluate("document.querySelector('#r-modal [data-act=\"resume\"]')?.click()");
    await sleep(300);
    const resumed = await page.evalJson("(() => { const ds = document.getElementById('app').dataset; const ui = document.getElementById('ui').dataset; return { phase: ds.phase, modal: ui.modal ?? null }; })()");
    add('offline', '断网暂停 / 继续：真实点击暂停按钮进入暂停弹层 → 点击继续恢复演奏（弹层清理）', pz.phase === 'paused' && pz.modal === 'pause' && pz.hasResume === true && resumed.phase === 'playing' && resumed.modal === null, JSON.stringify({ pz, resumed }));

    await page.evaluate('window.__rhythm3d.skipToResult()');
    await page.waitFor("!!document.querySelector('.result-sheet')", 6000, 'result sheet');
    await sleep(600);
    await page.screenshot(join(probesDir, `${stamp}-rhythm3d-pwa-offline-result.png`));
    const final = await page.evalJson(`(() => { const H = window.__rhythm3d; const app = document.getElementById('app'); const s = H.getState(); const sc = s.scene || {}; return { errors: [...H.errors], quality: app.dataset.quality, vfit: app.dataset.vfit ?? null, phase: app.dataset.phase, result: app.dataset.result ?? null, score: s.result?.score ?? 0, grade: document.querySelector('.result-grade')?.textContent?.trim() ?? '', stars: document.querySelector('.result-stars')?.textContent?.trim() ?? '', retry: !!document.querySelector('.result-actions [data-act=\"retry\"]'), next: !!document.querySelector('.result-actions [data-act=\"next\"]'), menuBtn: !!document.querySelector('.result-actions [data-act=\"menu\"]'), stats: { calls: sc.calls, triangles: sc.triangles },
      wl: s.whitelabel }; })()`);
    add('offline', '离线完整结算：通过（评级 S 或以上）/ 三星 / 得分 / 再来一次 + 下一首 + 返回菜单三按钮、ultra 档位保持', final.phase === 'result' && final.result === 'win' && /^S\+?$/.test(final.grade) && final.stars === '★★★' && final.score > 0 && final.retry === true && final.next === true && final.menuBtn === true && final.quality === 'ultra' && final.wl?.active === false, JSON.stringify({ grade: final.grade, score: final.score, stars: final.stars, quality: final.quality, calls: final.stats?.calls }));
    add('offline', '离线全程零应用错误', final.errors.length === 0 && page.exceptions.length === 0, JSON.stringify({ appErrors: final.errors, exceptions: page.exceptions.slice(0, 2) }));
    const realResourceErrors = page.loadingFailed.filter((e) => !/ERR_INTERNET_DISCONNECTED|ERR_NETWORK|ERR_FAILED/.test(e));
    add('runtime', '零未捕获异常 / 零 console error / 零资源加载失败（离线预期内网络错误除外）', page.consoleErrors.length === 0 && realResourceErrors.length === 0 && page.logErrors.length === 0, JSON.stringify({ consoleErrors: page.consoleErrors.slice(0, 2), loadingFailed: page.loadingFailed.slice(0, 2), logErrors: page.logErrors.slice(0, 2) }));

    await page.s('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => undefined);

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      generatedAt: new Date().toISOString(),
      suite: 'rhythm3d-pwa',
      version: appVersion,
      swVersion,
      cache: { key: online.key, entries: online.count, assets: assetList.length },
      offlineLoadMs,
      offlinePlay: { scored, result: { score: final.score, grade: final.grade, stars: final.stars, result: final.result }, calls: final.stats.calls, triangles: final.stats.triangles },
      shots: [`${stamp}-rhythm3d-pwa-offline-menu.png`, `${stamp}-rhythm3d-pwa-offline-countdown.png`, `${stamp}-rhythm3d-pwa-offline-play.png`, `${stamp}-rhythm3d-pwa-offline-pause.png`, `${stamp}-rhythm3d-pwa-offline-result.png`].map((f) => `docs/probes/${f}`),
      ok: failed === 0,
      passed,
      total: checks.length,
      checks,
    };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-rhythm3d-pwa.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[rhythm3d-pwa] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} offlineLoadMs=${offlineLoadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[rhythm3d-pwa] FATAL', error?.stack ?? error);
  process.exit(2);
});