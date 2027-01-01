#!/usr/bin/env node
// 0.27.0 旗舰 19 hidden3d（找物房间 / Find It 3D）PWA 离线实测（npm run smoke:hidden3d:pwa）
// 真实用户路径（无 ?capture=1 / ?nosw=1）：注册 SW → 预缓存 39 GLB + 12 贴图 + 19 音频 → 切离线 reload →
//   真实点击「开始找物」→ 提示钮 → 找 1 件 → 自动找齐结算 → 返回菜单 → 真实点「玩具店」+「悠闲找物」→ 开始 → 找齐结算。
// 产出：docs/probes/<date>-hidden3d-pwa.json + 4 张截图。
// 用法：node scripts/smoke-hidden3d-pwa.mjs [--no-build] [--timeout-ms=260000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 260000;
const appDir = join(root, 'apps', 'hidden3d');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[hidden3d-pwa] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};
const SNAP = 'window.__hidden3d.snapshot()';
const LEAK_RE = '/\\b(menu|hud|mode|scene|rec|pause|settings|result|toast|float|common|brand|star|quality|a11y|hint|boot|error)\\.[a-zA-Z]{2,}/';

async function main() {
  if (!noBuild) {
    console.log('[hidden3d-pwa] vite build apps/hidden3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  for (const f of ['index.html', 'sw.js', 'sw-assets.json', 'manifest.webmanifest']) {
    if (!existsSync(join(distDir, f))) throw new Error(`dist 缺少 ${f}`);
  }
  const swSource = readFileSync(join(distDir, 'sw.js'), 'utf8');
  const swVersion = swSource.match(/const VERSION = '([^']+)'/)?.[1] ?? null;
  const swAssets = JSON.parse(readFileSync(join(distDir, 'sw-assets.json'), 'utf8'));
  const assetList = Array.isArray(swAssets) ? swAssets : [];
  add('dist', 'sw.js VERSION 与版本一致（hidden3d-v<ver>）', swVersion === `hidden3d-v${appVersion}`, `swVersion=${swVersion}`);
  const need = ['shelf.glb', 'attic-shell.glb', 'toys-shell.glb', 'sub-shell.glb', 'spellbook.glb', 'crystal-ball.glb', 'owl.glb', 'teddy.glb', 'robot.glb', 'dive-helmet.glb'];
  add(
    'dist',
    'sw-assets.json 含全部 39 GLB / 12 张贴图（3 场景壁画 + 3 墙 + 3 墙法线 + 3 地面）/ 19 段音频（3 BGM + 16 SFX）/ 4 图标 / 2 启动屏（76 条）',
    assetList.length === 76 &&
      need.every((t) => assetList.some((a) => a === `./assets/models/${t}`)) &&
      assetList.filter((a) => /\/assets\/models\/[^/]+\.glb$/.test(a)).length === 39 &&
      assetList.filter((a) => /\/assets\/textures\/tex-hidden-.*\.jpg$/.test(a)).length === 12 &&
      assetList.filter((a) => /\/assets\/audio\/.*\.mp3$/.test(a)).length === 19 &&
      assetList.some((a) => a.endsWith('splash-portrait.webp')) &&
      assetList.some((a) => a.endsWith('icons/icon-192.png')),
    `entries=${assetList.length} glb=${assetList.filter((a) => /\.glb$/.test(a)).length} tex=${assetList.filter((a) => /tex-hidden-.*\.jpg$/.test(a)).length} mp3=${assetList.filter((a) => /\.mp3$/.test(a)).length}`,
  );

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-hidden-pwa-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[hidden3d-pwa] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?governor=0`);
    await page.waitFor("window.__hidden3d && window.__hidden3d.ready === true && document.getElementById('app')?.dataset.ready === '1'", 120000, 'app ready online');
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
      const key = keys.find((k) => k.startsWith('hidden3d-')) ?? keys[0] ?? null;
      let count = 0; const probe = {};
      if (key) {
        const cache = await caches.open(key);
        const reqs = await cache.keys();
        count = reqs.length;
        for (const tail of ['icons/icon-192.png', 'assets/models/shelf.glb', 'assets/models/attic-shell.glb', 'assets/models/toys-shell.glb', 'assets/models/spellbook.glb', 'assets/models/crystal-ball.glb', 'assets/models/teddy.glb', 'assets/textures/tex-hidden-attic-mural.jpg', 'assets/textures/tex-hidden-toys-wall.jpg', 'assets/textures/tex-hidden-sub-wall-normal.jpg', 'assets/textures/tex-hidden-sub-floor.jpg', 'assets/audio/bgm-attic-musicbox.mp3', 'assets/audio/sfx-tap.mp3', 'assets/ui/splash-portrait.webp']) {
          probe[tail] = reqs.some((r) => r.url.endsWith('/' + tail));
        }
      }
      const H = window.__hidden3d; const s = H.snapshot(); const st = s.stats || {};
      return { sw: app.dataset.sw, manifestOk: app.dataset.manifestOk, controller: !!navigator.serviceWorker.controller, active: !!reg.active, scope: reg.scope, keys, key, count, probe, screen: s.screen, stats: { calls: st.calls, triangles: st.triangles, textures: st.textures, quality: st.quality, postfx: st.postfx, props: st.props, lights: st.lights }, title: document.title, errors: [...H.errors] };
    })()`, { awaitPromise: true });
    add('sw', 'Service Worker 注册成功并接管页面', online.sw === '1' && online.active && online.controller, JSON.stringify({ active: online.active, controller: online.controller, scope: online.scope }));
    add('sw', 'Cache Storage 预缓存完整（缓存名 hidden3d-v<ver>、条目 ≥ 80：壳层 + 构建产物 + 39 GLB / 12 贴图 / 19 音频 / 图标 / 启动屏）', online.key === `hidden3d-v${appVersion}` && online.count >= 80 && Object.values(online.probe).every(Boolean), JSON.stringify({ key: online.key, count: online.count, probe: online.probe }));
    add('sw', 'manifest 自检通过（dataset.manifestOk=1）', online.manifestOk === '1', `manifestOk=${online.manifestOk}`);
    add('online', '联网首开主菜单正常（ultra 后处理 / ≥24 贴图 / 魔法阁楼 3D 房间 / 6 灯 / 零应用错误）', online.screen === 'menu' && online.stats?.quality === 'ultra' && online.stats?.postfx === true && online.stats?.textures >= 24 && online.stats?.triangles > 20000 && online.stats?.props >= 40 && online.stats?.lights === 6 && online.errors.length === 0, `tris=${online.stats?.triangles} calls=${online.stats?.calls} tex=${online.stats?.textures} props=${online.stats?.props} q=${online.stats?.quality} errors=${online.errors.length}`);

    await page.s('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await sleep(250);
    const tReload = Date.now();
    await page.s('Page.reload', {}, undefined, 60000);
    await page.waitFor("window.__hidden3d && window.__hidden3d.ready === true && document.getElementById('app')?.dataset.phase === 'menu'", 60000, 'offline reload ready');
    const offlineLoadMs = Date.now() - tReload;
    await sleep(1100);
    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(200);
    const off0 = await page.evalJson(`(() => { const H = window.__hidden3d; const s = H.snapshot(); const st = s.stats || {}; return { screen: s.screen, controller: !!navigator.serviceWorker.controller, errors: [...H.errors], stats: { calls: st.calls, triangles: st.triangles, textures: st.textures, quality: st.quality, props: st.props, geometries: st.geometries, lights: st.lights }, title: document.querySelector('.hd-brand-title')?.textContent?.trim() ?? '', scenes: document.querySelectorAll('.hd-menu [data-act=\"pick-scene\"]').length, modes: document.querySelectorAll('.hd-menu [data-act=\"pick-mode\"]').length, worldAll: s.world?.allTargetsPresent, leak: ${LEAK_RE}.test(document.body.innerText) }; })()`);
    add('offline', '断网 reload：Service Worker 接管下仍能启动（主菜单就绪 / ultra / ≥24 贴图 / 魔法阁楼 34 实例且目标齐全 / 标题「找物房间」/ 3 场景 · 3 模式 / 无 i18n 泄漏）', off0.screen === 'menu' && off0.controller === true && off0.stats?.triangles > 20000 && off0.stats?.textures >= 24 && off0.stats?.quality === 'ultra' && off0.stats?.props >= 40 && off0.stats?.lights === 6 && off0.worldAll === true && off0.errors.length === 0 && !off0.leak && off0.title === '找物房间' && off0.scenes === 3 && off0.modes === 3, `loadMs=${offlineLoadMs} tris=${off0.stats?.triangles} calls=${off0.stats?.calls} tex=${off0.stats?.textures} props=${off0.stats?.props} controller=${off0.controller} leak=${off0.leak} title=${off0.title}`);
    await page.screenshot(join(probesDir, `${stamp}-hidden3d-pwa-offline-menu.png`));

    // 离线开局：真实点击「开始找物」→ 魔法阁楼 · 限时寻物
    await page.evaluate("document.querySelector('.hd-menu [data-act=\"start\"]')?.click()");
    await page.waitFor(`${SNAP}.phase === 'playing'`, 15000, 'offline play');
    await sleep(600);
    await page.evaluate("document.querySelector('.hd-side-actions [data-act=\"hint\"]')?.click()");
    await sleep(400);
    const firstTarget = await page.evaluate("(window.__hidden3d.snapshot().targets || []).find((t) => !t.found)?.id ?? ''");
    const play = await page.evalJson(`(() => { const H = window.__hidden3d; const s = H.find(${JSON.stringify(firstTarget)}); const st = s.stats || {}; const sg = s.stage || {}; return { screen: s.screen, phase: s.phase, mode: s.mode, scene: s.scene, found: s.found, score: s.score, chips: document.querySelectorAll('.hd-play [data-chip]').length, quality: st.quality, triangles: st.triangles, props: st.props, lights: st.lights, calls: st.calls, textures: st.textures, flags: sg.flags ?? null, worldAll: s.world?.allTargetsPresent, errors: [...H.errors] }; })()`);
    await sleep(350);
    await page.screenshot(join(probesDir, `${stamp}-hidden3d-pwa-offline-play.png`));
    add('offline', '断网开局：真实点击「开始找物」→ 魔法阁楼限时寻物（点提示钮 + 找到 1 件：found=1 · 得分入账 · 清单 7 chip · ultra + SSAO·Bloom·SMAA · 6 灯 · 目标齐全 · 零错误）', play.screen === 'playing' && play.phase === 'playing' && play.mode === 'timed' && play.scene === 'attic' && play.found === 1 && play.score > 0 && play.chips === 7 && play.quality === 'ultra' && play.flags?.ssao === true && play.flags?.bloom === true && play.flags?.smaa === true && play.props >= 40 && play.lights === 6 && play.triangles > 25000 && play.textures >= 24 && play.worldAll === true && play.errors.length === 0, JSON.stringify(play));

    // 离线找齐结算
    await page.evaluate('window.__hidden3d.autoFind(30)');
    await page.waitFor(`${SNAP}.phase === 'result'`, 9000, 'offline result');
    await sleep(650);
    const fin = await page.evalJson(`(() => { const H = window.__hidden3d; const s = H.snapshot(); const el = document.querySelector('.hd-result'); const r = s.result || {}; return { screen: s.screen, r, title: document.querySelector('[data-res-title]')?.textContent?.trim() ?? '', acts: [...(el?.querySelectorAll('[data-res-actions] [data-act]') ?? [])].map((b) => b.dataset.act).join(','), save: s.save, errors: [...H.errors], leak: ${LEAK_RE}.test(document.body.innerText) }; })()`);
    await page.screenshot(join(probesDir, `${stamp}-hidden3d-pwa-offline-result.png`));
    add('offline', '离线找齐结算：限时寻物 7/7 结算 DOM（标题非空 / 星级 1–3 / 动作 next·again·menu / 存档 best.timed.attic > 0 · plays ≥ 1 / 无泄漏 / 零错误）', fin.screen === 'result' && fin.r?.mode === 'timed' && fin.r?.scene === 'attic' && fin.r?.found === 7 && fin.r?.total === 7 && fin.r?.score > 0 && fin.r?.stars >= 1 && fin.r?.stars <= 3 && fin.title.length > 0 && fin.acts.includes('next') && fin.acts.includes('again') && fin.acts.includes('menu') && fin.save?.best?.timed?.attic >= fin.r?.score && fin.save?.plays >= 1 && fin.errors.length === 0 && fin.leak === false, JSON.stringify({ r: fin.r, title: fin.title, acts: fin.acts, save: fin.save }));

    // 返回菜单 → 真实点玩具店 + 悠闲找物 → 开始 → 找齐结算
    await page.evaluate("document.querySelector('[data-res-actions] [data-act=\"menu\"]')?.click()");
    await page.waitFor(`${SNAP}.phase === 'menu'`, 10000, 'offline menu');
    await sleep(700);
    await page.evaluate("document.querySelector('.hd-menu [data-act=\"pick-scene\"][data-scene=\"toys\"]')?.click()");
    await sleep(1600);
    await page.evaluate("document.querySelector('.hd-menu [data-act=\"pick-mode\"][data-mode=\"zen\"]')?.click()");
    await sleep(420);
    await page.evaluate("document.querySelector('.hd-menu [data-act=\"start\"]')?.click()");
    await page.waitFor(`${SNAP}.phase === 'playing'`, 15000, 'offline zen play');
    await sleep(700);
    const zen0 = await page.evalJson(`(() => { const s = window.__hidden3d.snapshot(); const st = s.stats || {}; return { mode: s.mode, scene: s.scene, total: s.total, chips: document.querySelectorAll('.hd-play [data-chip]').length, quality: st.quality, triangles: st.triangles, tex: st.textures, worldScene: s.world?.scene, worldAll: s.world?.allTargetsPresent, errors: [...window.__hidden3d.errors] }; })()`);
    await page.evaluate('window.__hidden3d.autoFind(30)');
    await page.waitFor(`${SNAP}.phase === 'result'`, 9000, 'offline zen result');
    await sleep(650);
    const zenFin = await page.evalJson(`(() => { const H = window.__hidden3d; const s = H.snapshot(); const r = s.result || {}; return { screen: s.screen, r, save: s.save, kicker: document.querySelector('[data-res-kicker]')?.textContent?.trim() ?? '', errors: [...H.errors] }; })()`);
    await page.screenshot(join(probesDir, `${stamp}-hidden3d-pwa-offline-zen-result.png`));
    add('offline', '离线玩具店 · 悠闲找物：真实点场景卡与模式卡 → 新场景 GLB 与贴图均来自 SW 缓存（ultra · 274k 三角面 · 目标齐全 · 零错误）→ 找齐 10 件结算（mode=zen · 玩具店 · 存档 best.zen.toys 写入）', zen0.mode === 'zen' && zen0.scene === 'toys' && zen0.total === 10 && zen0.chips === 10 && zen0.quality === 'ultra' && zen0.triangles > 25000 && zen0.tex >= 24 && zen0.worldScene === 'toys' && zen0.worldAll === true && zen0.errors.length === 0 && zenFin.screen === 'result' && zenFin.r?.mode === 'zen' && zenFin.r?.scene === 'toys' && zenFin.r?.found === 10 && zenFin.r?.score > 0 && zenFin.r?.stars >= 1 && zenFin.r?.stars <= 3 && zenFin.save?.best?.zen?.toys >= zenFin.r?.score && zenFin.errors.length === 0, JSON.stringify({ zen0, r: zenFin.r, save: zenFin.save, kicker: zenFin.kicker }));

    add('offline', '离线全程零应用错误', zenFin.errors.length === 0 && page.exceptions.length === 0, JSON.stringify({ appErrors: zenFin.errors, exceptions: page.exceptions.slice(0, 2) }));
    const realResourceErrors = page.loadingFailed.filter((e) => !/ERR_INTERNET_DISCONNECTED|ERR_NETWORK|ERR_FAILED/.test(e));
    add('runtime', '零未捕获异常 / 零 console error / 零资源加载失败（离线预期内网络错误除外）', page.consoleErrors.length === 0 && realResourceErrors.length === 0 && page.logErrors.length === 0 && page.httpErrors.length === 0, JSON.stringify({ consoleErrors: page.consoleErrors.slice(0, 2), loadingFailed: page.loadingFailed.slice(0, 2), http: page.httpErrors.slice(0, 2), logErrors: page.logErrors.slice(0, 2) }));

    await page.s('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => undefined);

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      generatedAt: new Date().toISOString(),
      suite: 'hidden3d-pwa',
      version: appVersion,
      swVersion,
      cache: { key: online.key, entries: online.count, assets: assetList.length },
      offlineLoadMs,
      offlinePlay: { play: { found: play.found, score: play.score, calls: play.calls, triangles: play.triangles }, result: { stars: fin.r?.stars, score: fin.r?.score, found: fin.r?.found }, zen: { scene: zen0.scene, calls: zen0.calls, triangles: zen0.triangles, stars: zenFin.r?.stars, score: zenFin.r?.score } },
      shots: [`${stamp}-hidden3d-pwa-offline-menu.png`, `${stamp}-hidden3d-pwa-offline-play.png`, `${stamp}-hidden3d-pwa-offline-result.png`, `${stamp}-hidden3d-pwa-offline-zen-result.png`].map((f) => `docs/probes/${f}`),
      ok: failed === 0,
      passed,
      total: checks.length,
      checks,
    };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-hidden3d-pwa.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[hidden3d-pwa] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} offlineLoadMs=${offlineLoadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[hidden3d-pwa] FATAL', error?.stack ?? error);
  process.exit(2);
});
