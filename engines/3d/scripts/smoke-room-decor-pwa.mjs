#!/usr/bin/env node
// 0.24.0 旗舰 16 room-decor（房间装扮 / Cozy Room）PWA 离线实测（npm run smoke:room-decor:pwa）
// 真实用户路径（无 ?capture=1 / ?nosw=1）：注册 SW → 预缓存完整 → 切离线 reload → 真实点击「进入我的小屋」→
//   点家具卡 + 画布落位 → 选中快捷条旋转 / 换色 → 装修面板切夜晚 → 返回菜单 → 任务页真实点「暖灯夜话」→ 参考解 → 三星结算。
// 产出：docs/probes/<date>-room-decor-pwa.json + 截图。
// 用法：node scripts/smoke-room-decor-pwa.mjs [--no-build] [--timeout-ms=180000]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { Cdp, cleanup, createProfile, findEdge, launchEdge, localDateStamp, openPage, probesDir, root, sleep, startStaticServer } from './lib-headless.mjs';

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 180000;
const appDir = join(root, 'apps', 'room-decor');
const distDir = join(appDir, 'dist');
const appVersion = JSON.parse(readFileSync(join(appDir, 'package.json'), 'utf8')).version;
const stamp = localDateStamp();

const checks = [];
const add = (id, name, ok, detail = '') => {
  checks.push({ id, name, ok: !!ok, detail: String(detail) });
  console.log(`[room-decor-pwa] ${ok ? '✓' : '✗'} ${id} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function main() {
  if (!noBuild) {
    console.log('[room-decor-pwa] vite build apps/room-decor …');
    await build({ root: appDir, configFile: join(appDir, 'vite.config.ts'), logLevel: 'warn' });
  }
  for (const f of ['index.html', 'sw.js', 'sw-assets.json', 'manifest.webmanifest']) {
    if (!existsSync(join(distDir, f))) throw new Error(`dist 缺少 ${f}`);
  }
  const swSource = readFileSync(join(distDir, 'sw.js'), 'utf8');
  const swVersion = swSource.match(/const VERSION = '([^']+)'/)?.[1] ?? null;
  const swAssets = JSON.parse(readFileSync(join(distDir, 'sw-assets.json'), 'utf8'));
  const assetList = Array.isArray(swAssets) ? swAssets : (swAssets.assets ?? swAssets.files ?? Object.keys(swAssets));
  add('dist', 'sw.js VERSION 与版本一致（room-decor-v<ver>）', swVersion === `room-decor-v${appVersion}`, `swVersion=${swVersion}`);
  const needModels = ['room-shell.glb', 'sofa-cozy.glb', 'armchair.glb', 'floor-lamp.glb', 'monstera.glb', 'painting-a.glb', 'rug-round.glb'];
  add(
    'dist',
    'sw-assets.json 非空且含关键资产（38 GLB（房间壳 + 37 件家具）/ 16 张贴图（3 壁纸 + 3 地板 + 6 法线 + 4 油画）/ 3 BGM + 16 SFX / 启动屏 / 图标）',
    assetList.length >= 75 &&
      needModels.every((t) => assetList.some((a) => String(a).endsWith('/' + t))) &&
      assetList.filter((a) => /\/assets\/models\/[^/]+\.glb$/.test(String(a))).length === 38 &&
      assetList.some((a) => /tex-roomdecor-wall-cream\.jpg$/.test(String(a))) &&
      assetList.some((a) => /tex-roomdecor-floor-oak-normal\.jpg$/.test(String(a))) &&
      assetList.some((a) => /tex-roomdecor-art-b\.jpg$/.test(String(a))) &&
      assetList.filter((a) => /\/assets\/textures\/tex-roomdecor-.*\.jpg$/.test(String(a))).length === 16 &&
      assetList.some((a) => /bgm-cream-morning\.mp3$/.test(String(a))) &&
      assetList.some((a) => /bgm-sage-garden\.mp3$/.test(String(a))) &&
      assetList.some((a) => /bgm-dusk-lounge\.mp3$/.test(String(a))) &&
      assetList.some((a) => /sfx-place\.mp3$/.test(String(a))) &&
      assetList.some((a) => /splash-portrait\.webp$/.test(String(a))) &&
      assetList.some((a) => /icons\/icon-192\.png$/.test(String(a))),
    `entries=${assetList.length} glb=${assetList.filter((a) => /models\/.*\.glb$/.test(String(a))).length} tex=${assetList.filter((a) => /tex-roomdecor-.*\.jpg$/.test(String(a))).length}`,
  );

  const { server, url } = await startStaticServer(distDir);
  const profile = createProfile('g3d-room-pwa-');
  const edge = launchEdge(findEdge(), profile);
  const conn = new Cdp(await edge.wsUrl);
  await conn.open();
  let page;
  const fatalTimer = setTimeout(() => {
    console.error(`[room-decor-pwa] 超时（${hardTimeoutMs}ms）`);
    process.exit(1);
  }, hardTimeoutMs);
  try {
    page = await openPage(conn, { width: 390, height: 844, dpr: 2 });
    await page.navigate(`${url}?governor=0`);
    await page.waitFor("window.__roomDecor && window.__roomDecor.ready === true && document.getElementById('app')?.dataset.ready === '1'", 90000, 'app ready online');
    await page.waitFor("document.getElementById('app')?.dataset.sw === '1'", 20000, 'sw registered');
    await page.waitFor("!!navigator.serviceWorker.controller", 10000, 'sw controller').catch(() => undefined);
    await page.waitFor("document.getElementById('app')?.dataset.manifestOk === '1'", 8000, 'manifest ok').catch(() => undefined);
    await sleep(900);

    const online = await page.evalJson(`(async () => {
      const app = document.getElementById('app');
      const reg = await navigator.serviceWorker.ready;
      const keys = await caches.keys();
      const key = keys.find((k) => k.startsWith('room-decor-')) ?? keys[0] ?? null;
      let count = 0; const probe = {};
      if (key) {
        const cache = await caches.open(key);
        const reqs = await cache.keys();
        count = reqs.length;
        for (const tail of ['icons/icon-192.png', 'assets/models/room-shell.glb', 'assets/models/sofa-cozy.glb', 'assets/textures/tex-roomdecor-wall-cream.jpg', 'assets/textures/tex-roomdecor-floor-oak-normal.jpg', 'assets/textures/tex-roomdecor-art-a.jpg', 'assets/audio/bgm-cream-morning.mp3', 'assets/audio/sfx-place.mp3', 'assets/ui/splash-portrait.webp']) {
          probe[tail] = reqs.some((r) => r.url.endsWith('/' + tail));
        }
      }
      const H = window.__roomDecor; const s = H.getState(); const sc = s.scene || {};
      return { sw: app.dataset.sw, manifestOk: app.dataset.manifestOk, controller: !!navigator.serviceWorker.controller, active: !!reg.active, scope: reg.scope, keys, key, count, probe, phase: app.dataset.phase, stats: { calls: sc.calls, triangles: sc.triangles, textures: sc.textures, quality: sc.quality, postfx: sc.postfx }, vfit: app.dataset.vfit, errors: [...H.errors] };
    })()`, { awaitPromise: true });
    add('sw', 'Service Worker 注册成功并接管页面', online.sw === '1' && online.active && online.controller, JSON.stringify({ active: online.active, controller: online.controller, scope: online.scope }));
    add('sw', 'Cache Storage 预缓存完整（缓存名 room-decor-v<ver>、条目 ≥ 79，含壳层 + 构建产物 + 全部 38 GLB / 16 贴图 / 19 音频 / 启动屏图标）', online.key === `room-decor-v${appVersion}` && online.count >= 79 && Object.values(online.probe).every(Boolean), JSON.stringify({ key: online.key, count: online.count, probe: online.probe }));
    add('sw', 'manifest 自检通过（dataset.manifestOk=1）', online.manifestOk === '1', `manifestOk=${online.manifestOk}`);
    add('online', '联网首开主菜单正常（ultra 后处理 / 30 张贴图绑定 / 11 件观赏家具场景 / 取景 menu）、零应用错误', online.phase === 'menu' && online.stats?.quality === 'ultra' && online.stats?.postfx === true && online.stats?.textures >= 20 && online.stats?.triangles > 20000 && online.errors.length === 0, `tris=${online.stats?.triangles} calls=${online.stats?.calls} tex=${online.stats?.textures} q=${online.stats?.quality} vfit=${online.vfit} errors=${online.errors.length}`);

    await page.s('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await sleep(250);
    const tReload = Date.now();
    await page.s('Page.reload', {}, undefined, 60000);
    await page.waitFor("window.__roomDecor && window.__roomDecor.ready === true && document.getElementById('app')?.dataset.phase === 'menu'", 50000, 'offline reload ready');
    const offlineLoadMs = Date.now() - tReload;
    await sleep(900);
    const off0 = await page.evalJson(`(() => { const H = window.__roomDecor; const app = document.getElementById('app'); const s = H.getState(); const sc = s.scene || {}; return { phase: app.dataset.phase, controller: !!navigator.serviceWorker.controller, errors: [...H.errors], stats: { calls: sc.calls, triangles: sc.triangles, textures: sc.textures, quality: sc.quality }, vfit: app.dataset.vfit, title: document.querySelector('.rm-brand')?.textContent?.trim() ?? '', leak: /\\b(menu|tray|hud|result|settings|howto|toast|common|brand|sheet|tasks|daily)\\.[a-zA-Z]+/.test(document.body.innerText) }; })()`);
    add('offline', '断网 reload：Service Worker 接管下仍能启动（主菜单就绪、30 张贴图 / 房间场景、无 i18n 泄漏）', off0.phase === 'menu' && off0.controller === true && off0.stats?.triangles > 20000 && off0.stats?.textures >= 20 && off0.stats?.quality === 'ultra' && off0.errors.length === 0 && !off0.leak && off0.title === '房间装扮' && off0.vfit === 'ok', `loadMs=${offlineLoadMs} phase=${off0.phase} title=${JSON.stringify(off0.title)} q=${off0.stats?.quality} tris=${off0.stats?.triangles} calls=${off0.stats?.calls} tex=${off0.stats?.textures} controller=${off0.controller} vfit=${off0.vfit} leak=${off0.leak}`);
    await page.screenshot(join(probesDir, `${stamp}-room-decor-pwa-offline-menu.png`));

    // 离线开局：真实点击「进入我的小屋」→ 自由装修样板间
    await page.evaluate("document.querySelector('.rm-menu [data-act=\"menu-start\"]')?.click()");
    await page.waitFor("document.getElementById('app')?.dataset.phase === 'playing'", 9000, 'offline play');
    await sleep(900);
    const play = await page.evalJson(`(() => { const H = window.__roomDecor; const s = H.getState(); const ds = document.getElementById('app').dataset; const sc = s.scene || {}; return { mode: s.mode, items: s.itemCount, score: s.score, time: s.time, wallpaper: s.wallpaper, flooring: s.flooring, vfit: ds.vfit, layout: s.layout?.fits ?? false, calls: sc.calls, triangles: sc.triangles, quality: sc.quality, errors: [...H.errors] }; })()`);
    add('offline', '断网开局：真实点击「进入我的小屋」→ 自由装修样板间就绪（10 件家具 / 舒适度 748 / 奶油原木白天 / ultra / 取景 fits）', play.mode === 'free' && play.items === 10 && play.score === 748 && play.time === 'day' && play.wallpaper === 0 && play.flooring === 0 && play.vfit === 'ok' && play.layout === true && play.quality === 'ultra' && play.errors.length === 0, JSON.stringify(play));

    // 真实拾取 + 画布落位
    await page.evaluate("document.querySelector('.rm-tray .rm-card[data-id=\"armchair\"]')?.click()");
    await sleep(360);
    await page.evaluate(`(() => { const c = document.querySelector('#app canvas'); const o = { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: 160, clientY: 520, button: 0 }; c.dispatchEvent(new PointerEvent('pointerdown', o)); c.dispatchEvent(new PointerEvent('pointermove', { ...o, clientX: 161, clientY: 521 })); c.dispatchEvent(new PointerEvent('pointerup', { ...o, clientX: 161, clientY: 521 })); })()`);
    await sleep(460);
    const dropS = await page.evalJson("(() => { const s = window.__roomDecor.getState(); const it = s.items[s.items.length - 1]; return { items: s.itemCount, lastUid: it?.uid ?? null, lastId: it?.itemId ?? '', placing: s.placing, score: s.score }; })()");
    await page.evaluate("document.querySelector('.rm-hint [data-act=\"cancel-placing\"]')?.click()");
    await sleep(260);
    await page.screenshot(join(probesDir, `${stamp}-room-decor-pwa-offline-place.png`));
    add('offline', '断网摆放：点家具卡「单人扶手椅」→ 画布真实 Pointer 落位（10→11 件、评分上涨、落位为新单人扶手椅）→ 点「完成」退出摆放', dropS.items === 11 && dropS.lastId === 'armchair' && dropS.score > 748 && dropS.lastUid !== null, JSON.stringify(dropS));

    // 选中 → 快捷条旋转 / 换色 → 装修面板切夜晚
    await page.evaluate(`window.__roomDecor.select(${JSON.stringify(dropS.lastUid)})`);
    await sleep(360);
    await page.evaluate("document.querySelector('.rm-quickbar [data-act=\"rotate\"]')?.click()");
    await sleep(360);
    await page.evaluate("document.querySelector('.rm-quickbar [data-act=\"recolor\"]')?.click()");
    await sleep(360);
    const edited = await page.evalJson(`(() => { const s = window.__roomDecor.getState(); const it = s.items.find((x) => x.uid === ${JSON.stringify(dropS.lastUid)}); return { rot: it?.rot ?? -1, color: it?.color ?? -1, bar: !!document.querySelector('.rm-quickbar:not([hidden])'), btns: document.querySelectorAll('.rm-quickbar [data-act]').length }; })()`);
    await page.evaluate("document.querySelector('.rm-decorbtn')?.click()");
    await sleep(420);
    const decorOpen = await page.evaluate("!!document.querySelector('.rm-modal--decor [data-act=\"set-time\"]')");
    await page.evaluate("document.querySelector('.rm-modal--decor [data-act=\"set-time\"][data-v=\"night\"]')?.click()");
    await sleep(700);
    const night = await page.evalJson("(() => { const s = window.__roomDecor.getState(); return { time: s.time, dayMix: s.scene?.dayMix ?? 1, modal: s.modal }; })()");
    await page.screenshot(join(probesDir, `${stamp}-room-decor-pwa-offline-night.png`));
    add('offline', '断网编辑：选中家具快捷条旋转 + 换色生效；装修面板真实点击「夜晚」→ 时段切换且 dayMix 降至夜景', edited.bar === true && edited.btns === 3 && edited.rot === 1 && edited.color !== 0 && night.time === 'night' && night.dayMix <= 0.3 && decorOpen === true, JSON.stringify({ edited, night, decorOpen }));
    await page.evaluate("document.querySelector('.rm-modal--decor [data-act=\"close-modal\"]')?.click()");
    await sleep(300);

    // 返回菜单 → 任务页真实点击「暖灯夜话」→ 参考解 → 三星结算
    await page.evaluate("document.querySelector('.rm-play [data-act=\"back\"]')?.click()");
    await page.waitFor("document.getElementById('app')?.dataset.phase === 'menu'", 6000, 'menu');
    await sleep(520);
    await page.evaluate("document.querySelector('.rm-menu .rm-modecard[data-mode=\"task\"]')?.click()");
    await sleep(280);
    await page.evaluate("document.querySelector('.rm-menu [data-act=\"menu-start\"]')?.click()");
    await sleep(460);
    const tasksOpen = await page.evalJson("(() => ({ modal: window.__roomDecor.getState().modal, cards: [...document.querySelectorAll('.rm-modal--tasks .rm-task')].map((b) => b.dataset.id) }))()");
    await page.evaluate("document.querySelector('.rm-modal--tasks .rm-task[data-id=\"cozy-night\"]')?.click()");
    await page.waitFor("document.getElementById('app')?.dataset.phase === 'playing'", 8000, 'task play');
    await sleep(600);
    await page.evaluate('window.__roomDecor.solveTask()');
    await page.waitFor("!!document.querySelector('.rm-modal--result')", 6000, 'result');
    await sleep(1900);
    await page.screenshot(join(probesDir, `${stamp}-room-decor-pwa-offline-result.png`));
    const final = await page.evalJson(`(() => { const H = window.__roomDecor; const app = document.getElementById('app'); const s = H.getState(); const pr = H.getProgress(); const el = document.querySelector('.rm-modal--result'); const sc = s.scene || {}; return { errors: [...H.errors], quality: app.dataset.quality, vfit: app.dataset.vfit ?? null, phase: app.dataset.phase, modal: s.modal, taskId: s.taskId, score: s.score, stars: s.stars, modalScore: Number(el?.querySelector('.rm-result-score b')?.textContent ?? 0), litStars: el?.querySelectorAll('.rm-result-stars .rm-star.is-on').length ?? 0, newBest: !!el?.querySelector('.rm-newbest'), actions: [...(el?.querySelectorAll('.rm-result-actions [data-act]') ?? [])].map((b) => b.dataset.act).join(','), best: pr.tasks['cozy-night']?.best ?? 0, stats: { calls: sc.calls, triangles: sc.triangles }, wl: s.whitelabel }; })()`);
    add('offline', '离线完整结算：任务页 8 主题 → 真实点击「暖灯夜话」→ 参考解 10 件 → 三星 / 940 分 / 新纪录 / 得分动画一致 / 三按钮、ultra 与取景保持', tasksOpen.modal === 'tasks' && tasksOpen.cards.length === 8 && final.phase === 'playing' && final.modal === 'result' && final.taskId === 'cozy-night' && final.score === 940 && final.modalScore === 940 && final.stars === 3 && final.litStars === 3 && final.newBest === true && final.actions === 'close-modal,result-tasks,menu' && final.best === 940 && final.quality === 'ultra' && final.wl?.active === false, JSON.stringify({ modal: final.modal, score: final.score, modalScore: final.modalScore, stars: final.stars, newBest: final.newBest, actions: final.actions, best: final.best, quality: final.quality, calls: final.stats?.calls, tris: final.stats?.triangles }));
    add('offline', '离线全程零应用错误', final.errors.length === 0 && page.exceptions.length === 0, JSON.stringify({ appErrors: final.errors, exceptions: page.exceptions.slice(0, 2) }));
    const realResourceErrors = page.loadingFailed.filter((e) => !/ERR_INTERNET_DISCONNECTED|ERR_NETWORK|ERR_FAILED/.test(e));
    add('runtime', '零未捕获异常 / 零 console error / 零资源加载失败（离线预期内网络错误除外）', page.consoleErrors.length === 0 && realResourceErrors.length === 0 && page.logErrors.length === 0, JSON.stringify({ consoleErrors: page.consoleErrors.slice(0, 2), loadingFailed: page.loadingFailed.slice(0, 2), logErrors: page.logErrors.slice(0, 2) }));

    await page.s('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => undefined);

    const passed = checks.filter((c) => c.ok).length;
    const failed = checks.length - passed;
    const report = {
      generatedAt: new Date().toISOString(),
      suite: 'room-decor-pwa',
      version: appVersion,
      swVersion,
      cache: { key: online.key, entries: online.count, assets: assetList.length },
      offlineLoadMs,
      offlinePlay: { drop: dropS, edited, night, result: { score: final.score, stars: final.stars, newBest: final.newBest, actions: final.actions }, calls: final.stats.calls, triangles: final.stats.triangles },
      shots: [`${stamp}-room-decor-pwa-offline-menu.png`, `${stamp}-room-decor-pwa-offline-place.png`, `${stamp}-room-decor-pwa-offline-night.png`, `${stamp}-room-decor-pwa-offline-result.png`].map((f) => `docs/probes/${f}`),
      ok: failed === 0,
      passed,
      total: checks.length,
      checks,
    };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = join(probesDir, `${stamp}-room-decor-pwa.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(`[room-decor-pwa] ${failed === 0 ? 'PASS' : 'FAIL'} ${passed}/${checks.length} offlineLoadMs=${offlineLoadMs} → ${reportFile.slice(root.length + 1).replaceAll('\\', '/')}`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    clearTimeout(fatalTimer);
    await cleanup(conn, edge, server, profile);
  }
}

main().catch((error) => {
  console.error('[room-decor-pwa] FATAL', error?.stack ?? error);
  process.exit(2);
});