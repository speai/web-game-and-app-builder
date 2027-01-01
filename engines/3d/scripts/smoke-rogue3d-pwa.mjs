#!/usr/bin/env node
// 0.28.0 旗舰 20 rogue3d（迷你肉鸽 / Rogue Cubes）PWA 离线实测（npm run smoke:rogue3d:pwa）
// 真实路径（无 ?capture=1 / ?nosw=1）：注册 SW → 预缓存 32 GLB + 三主题贴图 + 19 音频 → 断网 reload →
//   点「霜晶冰窖」→ 点「进入地牢」→ 自动通关结算 → 返回菜单 → 每日挑战 → 自动通关结算。
// 产出：docs/probes/<date>-rogue3d-pwa.json + 离线菜单 / 离线战斗 / 离线结算 3 张截图。
// 用法：node scripts/smoke-rogue3d-pwa.mjs [--no-build] [--timeout-ms=260000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 260000;
const appDir = join(root, 'apps', 'rogue3d');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();
const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[rogue3d-pwa] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};
const SNAP = 'window.__rogue3d.snapshot()';

async function main() {
  if (!noBuild) {
    console.log('[rogue3d-pwa] vite build apps/rogue3d …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  for (const f of ['index.html', 'sw.js', 'sw-assets.json', 'manifest.webmanifest']) if (!existsSync(join(distDir, f))) throw new Error(`dist 缺少 ${f}`);
  const swVersion = readFileSync(join(distDir, 'sw.js'), 'utf8').match(/const VERSION = '([^']+)'/)?.[1] ?? null;
  const assetList = JSON.parse(readFileSync(join(distDir, 'sw-assets.json'), 'utf8'));
  add('dist', `sw.js VERSION 与版本一致（rogue3d-v${appVersion}）`, swVersion === `rogue3d-v${appVersion}`, `swVersion=${swVersion}`);
  add('dist', 'sw-assets.json 含 32 GLB / 12 三主题贴图 / 19 音频（3 BGM + 16 SFX）/ 4 图标 / 2 启动屏（69 条）', assetList.length === 69 && assetList.filter((a) => /\.glb$/.test(a)).length === 32 && assetList.filter((a) => /tex-rogue-.*\.jpg$/.test(a)).length === 12 && assetList.filter((a) => /\.mp3$/.test(a)).length === 19 && assetList.some((a) => a.endsWith('splash-portrait.webp')) && assetList.some((a) => a.endsWith('icons/icon-192.png')), `entries=${assetList.length}`);

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-rogue-pwa-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const timer = setTimeout(() => { console.error(`[rogue3d-pwa] 超时（${hardTimeoutMs}ms）`); process.exit(1); }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?governor=0`);
    await page.waitFor('window.__rogue3d && window.__rogue3d.ready === true && document.getElementById(\'app\')?.dataset.ready === \'1\'', 120000, 'online ready');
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
      const key = keys.find((k) => k.startsWith('rogue3d-')) ?? keys[0] ?? null;
      let count = 0; const probe = {};
      if (key) {
        const cache = await caches.open(key);
        const reqs = await cache.keys();
        count = reqs.length;
        for (const tail of ['icons/icon-192.png', 'assets/models/hero.glb', 'assets/models/slime.glb', 'assets/models/skeleton.glb', 'assets/models/portal.glb', 'assets/textures/tex-rogue-dungeon-mural.jpg', 'assets/textures/tex-rogue-ice-floor.jpg', 'assets/textures/tex-rogue-library-wall-normal.jpg', 'assets/audio/sfx-hit.mp3', 'assets/ui/splash-portrait.webp']) probe[tail] = reqs.some((r) => r.url.endsWith('/' + tail));
      }
      const H = window.__rogue3d; const s = H.snapshot(); const st = s.stage || {}; const w = s.world || {};
      return { sw: app.dataset.sw, manifestOk: app.dataset.manifestOk, controller: !!navigator.serviceWorker.controller, active: !!reg.active, scope: reg.scope, key, count, probe, screen: s.screen, stats: { calls: st.calls, triangles: st.triangles, textures: st.textures, quality: st.quality, postfx: st.postfx }, roomReady: w.roomReady, errors: H.errors.length };
    })()`, { awaitPromise: true });
    add('sw', 'Service Worker 注册成功并接管页面', online.sw === '1' && online.active && online.controller, JSON.stringify({ active: online.active, controller: online.controller, scope: online.scope }));
    add('sw', `Cache Storage 预缓存完整（缓存名 rogue3d-v${appVersion}，条目 ≥ 70：壳层 + 构建产物 + 32 GLB / 12 贴图 / 19 音频 / 图标 / 启动屏）`, online.key === `rogue3d-v${appVersion}` && online.count >= 70 && Object.values(online.probe).every(Boolean), JSON.stringify({ key: online.key, count: online.count, probe: online.probe }));
    add('sw', 'manifest 自检通过（dataset.manifestOk=1）', online.manifestOk === '1', `manifestOk=${online.manifestOk}`);
    add('online', '联网首开主菜单正常（ultra 后处理 / 3D 地牢房间就绪 / 零应用错误）', online.screen === 'menu' && online.stats?.quality === 'ultra' && online.stats?.postfx === true && online.stats?.textures >= 20 && online.stats?.triangles > 100000 && online.roomReady === true && online.errors === 0, `tris=${online.stats?.triangles} calls=${online.stats?.calls} tex=${online.stats?.textures} q=${online.stats?.quality} errors=${online.errors}`);

    await page.s('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await sleep(250);
    await page.s('Page.reload', {}, undefined, 60000);
    await page.waitFor("window.__rogue3d && window.__rogue3d.ready === true && document.getElementById('app')?.dataset.phase === 'menu'", 60000, 'offline reload ready');
    await sleep(1100);
    await page.evaluate("document.querySelector('#g3d-af [data-af-act=\"dismiss-install\"]')?.click()");
    await sleep(200);
    const off0 = await page.evalJson(`(() => { const H = window.__rogue3d; const s = H.snapshot(); const st = s.stage || {}; const w = s.world || {}; return { screen: s.screen, controller: !!navigator.serviceWorker.controller, errors: H.errors.length, quality: st.quality, postfx: st.postfx, triangles: st.triangles, textures: st.textures, roomReady: w.roomReady, props: Number(w.props ?? 0), enemies: (w.enemies || []).length, title: document.querySelector('.rg-brand-text h1')?.textContent?.trim() ?? '', themes: document.querySelectorAll('.rg-theme-row .rg-pick[data-theme]').length }; })()`);
    await page.screenshot(join(probesDir, `${stamp}-rogue3d-pwa-offline-menu.png`));
    add('offline', '断网 reload：SW 接管下仍能启动（主菜单 / ultra / ≥20 贴图 / 沉眠地牢房间就绪 / 3 主题卡 / 标题「迷你肉鸽」/ 零错误）', off0.screen === 'menu' && off0.controller === true && off0.quality === 'ultra' && off0.postfx === true && off0.triangles > 100000 && off0.textures >= 20 && off0.roomReady && off0.props >= 12 && off0.enemies === 3 && off0.title === '迷你肉鸽' && off0.themes === 3 && off0.errors === 0, JSON.stringify(off0));

    // 离线：点霜晶冰窖 → 点进入地牢
    await page.evaluate("document.querySelector('.rg-theme-row .rg-pick[data-theme=\"ice\"]')?.click()");
    await sleep(1300);
    await page.evaluate("document.querySelector('.rg-menu-card [data-act=\"start\"]')?.click()");
    await page.waitFor(`${SNAP}.phase === 'playing'`, 15000, 'offline play');
    await sleep(900);
    await page.evaluate("document.querySelector('.rg-dpad .rg-dbtn[data-dx=\"1\"]')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 5, pointerType: 'touch' }))");
    await sleep(120);
    await page.evaluate("document.querySelector('.rg-dpad .rg-dbtn[data-dx=\"1\"]')?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 5, pointerType: 'touch' }))");
    await sleep(650);
    const play = await page.evalJson(`(() => { const H = window.__rogue3d; const s = H.snapshot(); const st = s.stage || {}; const w = s.world || {}; return { screen: s.screen, phase: s.phase, mode: s.mode, theme: s.theme, floor: s.floor, turn: s.turn, hp: s.hp, enemies: s.enemies.length, roomReady: w.roomReady, props: Number(w.props ?? 0), quality: st.quality, flags: st.flags ?? null, triangles: st.triangles, textures: st.textures, errors: H.errors.length }; })()`);
    await page.screenshot(join(probesDir, `${stamp}-rogue3d-pwa-offline-play.png`));
    add('offline', '断网开局：真实点「霜晶冰窖」+「进入地牢」→ 冰窖主题 GLB 与贴图来自 SW 缓存（ultra + SSAO·Bloom·SMAA · 房间就绪 · 方向键真实走一步回合推进 · 零错误）', play.screen === 'playing' && play.phase === 'playing' && play.mode === 'adventure' && play.theme === 'ice' && play.floor === 1 && play.turn >= 1 && play.hp > 0 && play.enemies === 3 && play.roomReady && play.props >= 12 && play.quality === 'ultra' && play.flags?.ssao === true && play.flags?.bloom === true && play.flags?.smaa === true && play.triangles > 80000 && play.textures >= 20 && play.errors === 0, JSON.stringify(play));

    await page.evaluate('window.__rogue3d.autoFinish(8000)');
    await page.waitFor(`${SNAP}.phase === 'result'`, 15000, 'offline result');
    await sleep(1200);
    const fin = await page.evalJson(`(() => { const H = window.__rogue3d; const s = H.snapshot(); const r = s.result || {}; return { screen: s.screen, phase: s.phase, mode: r.mode, theme: r.theme, won: r.won, score: r.score, stars: r.stars, floors: r.floorsCleared, best: s.save?.adventure?.ice?.score ?? 0, card: !!document.querySelector('.rg-res-card'), acts: [...document.querySelectorAll('.rg-res-actions button')].map((b) => b.dataset.act), errors: H.errors.length }; })()`);
    await page.screenshot(join(probesDir, `${stamp}-rogue3d-pwa-offline-result.png`));
    add('offline', '断网自动通关结算：冒险 · 霜晶冰窖十层胜利（分 > 0 / 3 星 / 最佳纪录写入存档 / 结算卡片与再次挑战·下一主题·返回菜单齐全 / 零错误）', fin.screen === 'result' && fin.mode === 'adventure' && fin.theme === 'ice' && fin.won === true && fin.score > 0 && fin.stars === 3 && fin.floors === 10 && fin.best >= fin.score && fin.card && fin.acts.includes('again') && fin.acts.includes('menu') && fin.errors === 0, JSON.stringify(fin));

    await page.evaluate("document.querySelector('.rg-res-actions [data-act=\"menu\"]')?.click()");
    await page.waitFor(`${SNAP}.phase === 'menu'`, 10000, 'offline menu');
    await sleep(800);
    await page.evaluate("document.querySelector('.rg-mode-row .rg-pick[data-mode=\"daily\"]')?.click()");
    await sleep(1200);
    await page.evaluate("document.querySelector('.rg-menu-card [data-act=\"start\"]')?.click()");
    await page.waitFor(`${SNAP}.phase === 'playing'`, 15000, 'offline daily');
    await sleep(900);
    const daily = await page.evalJson(`(() => { const s = window.__rogue3d.snapshot(); return { mode: s.mode, theme: s.theme, floor: s.floor, enemies: s.enemies.length, errors: window.__rogue3d.errors.length }; })()`);
    await page.evaluate('window.__rogue3d.autoFinish(8000)');
    await page.waitFor(`${SNAP}.phase === 'result'`, 15000, 'offline daily result');
    await sleep(900);
    const dailyFin = await page.evalJson(`(() => { const H = window.__rogue3d; const s = H.snapshot(); const r = s.result || {}; return { screen: s.screen, mode: r.mode, theme: r.theme, won: r.won, score: r.score, dailyBest: s.save?.dailyBest?.score ?? 0, dailyDate: s.save?.dailyDate ?? null, errors: H.errors.length }; })()`);
    add('offline', '断网每日挑战：菜单点每日挑战（今日固定主题）→ 开始 → 自动通关结算 → 每日最佳成绩写入存档，零错误', daily.mode === 'daily' && daily.floor === 1 && daily.enemies === 3 && daily.errors === 0 && dailyFin.mode === 'daily' && dailyFin.won === true && dailyFin.score > 0 && dailyFin.dailyBest >= dailyFin.score && dailyFin.dailyDate !== null && dailyFin.errors === 0, JSON.stringify({ daily, dailyFin }));

    add('offline', '离线全程零应用错误', dailyFin.errors === 0 && page.exceptions.length === 0, JSON.stringify({ appErrors: dailyFin.errors, exceptions: page.exceptions.slice(0, 2) }));
    const realResourceErrors = page.loadingFailed.filter((e) => !/ERR_INTERNET_DISCONNECTED|ERR_NETWORK|ERR_FAILED/.test(e));
    add('runtime', '零未捕获异常 / 零 console error / 零资源加载失败（离线预期内网络错误除外）', page.consoleErrors.length === 0 && realResourceErrors.length === 0 && page.logErrors.length === 0 && page.httpErrors.length === 0, JSON.stringify({ ce: page.consoleErrors.slice(0, 2), lf: page.loadingFailed.slice(0, 2), http: page.httpErrors.slice(0, 2), logs: page.logErrors.slice(0, 2) }));
    await page.s('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => undefined);

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    mkdirSync(probesDir, { recursive: true });
    const file = join(probesDir, `${stamp}-rogue3d-pwa.json`);
    writeFileSync(file, `${JSON.stringify({ suite: 'rogue3d-pwa', generatedAt: new Date().toISOString(), appVersion, passed, total: checks.length, ok: failed === 0, checks }, null, 2)}\n`, 'utf8');
    console.log(`[rogue3d-pwa] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} → ${file.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(timer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => { console.error('[rogue3d-pwa] FATAL', error?.stack ?? error); process.exit(2); });
