// 3D 1.2.0-β/rc 素材库自选配乐探针：真实静态服务器 + 无头 Edge（CDP），覆盖全部 20 款模板。
// 验证：20 款模板配乐面板均出现 59 张卡（默认 + 58 首库内 BGM）；选择写入 GameConfig.assets.bgm；
// 三款代表模板（match3-3d / lane-runner / rhythm3d）选择后导出单文件体积增量与 studio-selected.mp3 打包；
// match3-3d 另验 PWA zip 内含 studio-selected.mp3 且字节与源一致、sw-assets 预缓存补入、game-config 携带选择；
// 20 款 app 的 dist JS 均含 studio-selected.mp3 接线。用法：node scripts/studio-library-probe.mjs（先 npm run build:studio）。
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { startStaticServer, withEdge, openPage, sleep, unzip } from './studio-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(REPO, 'apps', 'studio', 'dist');
const PROBES = path.join(REPO, 'docs', 'probes');
const REPORT = path.join(PROBES, '2026-12-31-studio-library-probe.json');
const PICK = '3d:hoops:bgm-street-neon';
const ALL_TEMPLATES = ['lane-runner', 'tilt-maze', 'whack3d', 'hoops', 'hop-platform', 'match3-3d', 'sokoban3d', 'diorama', 'cube-turn', 'bowling', 'escape-room', 'td3d', 'pool3d', 'golf3d', 'rhythm3d', 'room-decor', 'kart-lap', 'idle-mine3d', 'hidden3d', 'rogue3d'];

async function waitDownload(dir, timeoutMs = 60000) {
  const t0 = Date.now();
  let last = -1;
  while (Date.now() - t0 < timeoutMs) {
    const files = (await fsp.readdir(dir).catch(() => [])).filter((f) => !f.endsWith('.crdownload') && !f.endsWith('.tmp'));
    if (files.length > 0) {
      const file = path.join(dir, files[0]);
      const size = (await fsp.stat(file).catch(() => ({ size: -1 }))).size;
      if (size > 0 && size === last) return file;
      last = size;
    }
    await sleep(150);
  }
  throw new Error(`下载超时：${dir}`);
}

const checks = [];
const add = (name, ok, detail = '') => {
  checks.push({ name, ok: !!ok, detail: String(detail).slice(0, 500) });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ` — ${String(detail).slice(0, 180)}` : ''}`);
};

const server = await startStaticServer(DIST);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'g3d-studio-lib-'));
const report = { startedAt: new Date().toISOString(), pick: PICK, templates: ALL_TEMPLATES, checks, errors: [] };
try {
  await withEdge('g3d-studio-lib-', async ({ conn, browser }) => {
    report.browser = browser;
    const buckets = { exceptions: [], consoleErrors: [], loadingFailed: [] };
    const page = await openPage(conn, `${server.url}/index.html`, { width: 1440, height: 960, buckets });
    await page.goto(`${server.url}/index.html`);
    await page.waitFor('window.__studio && window.__studio.ready === true', 20000, 'studio ready');

    // 1) 全部 20 款模板：配乐面板均为就绪态（59 卡、默认选中、无残留说明态）
    const panelRows = [];
    for (const slug of ALL_TEMPLATES) {
      await page.evalJson(`(() => { window.__studio.setTemplate('${slug}'); window.__studio.goStep(2); return true; })()`);
      await sleep(260);
      const row = await page.evalJson(`(() => ({
        slug: '${slug}',
        kind: document.querySelector('[data-bgm-library]')?.dataset.bgmLibrary ?? null,
        cards: document.querySelectorAll('.bgm-card').length,
        on: document.querySelectorAll('.bgm-card.is-on').length,
        onId: document.querySelector('.bgm-card.is-on')?.dataset.bgmId ?? null,
        hasPick: !!document.querySelector('[data-bgm-id=${JSON.stringify(PICK)}]'),
        cfgAssets: window.__studio.getConfig().assets ?? null,
        note: document.querySelector('[data-bgm-slot-note]')?.textContent ?? null,
        val: document.querySelector('[data-bgm-library] .block__val')?.textContent ?? '',
        iconLib: document.querySelector('[data-icon-library]')?.dataset.iconLibrary ?? null,
        iconCount: document.querySelector('[data-icon-library]')?.dataset.iconCount ?? null,
        iconCards: document.querySelectorAll('[data-icon-library] .media-card--icon').length,
        iconOn: document.querySelectorAll('[data-icon-library] .media-card--icon.is-on').length,
        splashLib: document.querySelector('[data-splash-library]')?.dataset.splashLibrary ?? null,
        splashCount: document.querySelector('[data-splash-library]')?.dataset.splashCount ?? null,
        splashCards: document.querySelectorAll('[data-splash-library] .splash-card').length,
        splashOn: document.querySelectorAll('[data-splash-library] .splash-card.is-on').length,
        introLib: document.querySelector('[data-intro-library]')?.dataset.introLibrary ?? null,
        introCount: document.querySelector('[data-intro-library]')?.dataset.introCount ?? null,
        introCards: document.querySelectorAll('[data-intro-library] .intro-card').length,
        introOn: document.querySelectorAll('[data-intro-library] .intro-card.is-on').length,
        introMasterCount: document.querySelector('[data-intro-library]')?.dataset.introMasterCount ?? null,
        outroLib: document.querySelector('[data-outro-library]')?.dataset.outroLibrary ?? null,
        outroCount: document.querySelector('[data-outro-library]')?.dataset.outroCount ?? null,
        outroCards: document.querySelectorAll('[data-outro-library] .intro-card').length,
        outroOn: document.querySelectorAll('[data-outro-library] .intro-card.is-on').length,
        transitionLib: document.querySelector('[data-transition-library]')?.dataset.transitionLibrary ?? null,
        transitionCount: document.querySelector('[data-transition-library]')?.dataset.transitionCount ?? null,
        transitionCards: document.querySelectorAll('[data-transition-library] .intro-card').length,
        transitionOn: document.querySelectorAll('[data-transition-library] .intro-card.is-on').length,
        themeLib: document.querySelector('[data-theme-texture-library]')?.dataset.themeTextureLibrary ?? null,
        themeCount: document.querySelector('[data-theme-texture-library]')?.dataset.themeTextureCount ?? null,
        themeCards: document.querySelectorAll('[data-theme-texture-library] .appearance-card').length,
        themeOn: document.querySelectorAll('[data-theme-texture-library] .appearance-card.is-on').length,
        modelLib: document.querySelector('[data-model-library]')?.dataset.modelLibrary ?? null,
        modelCount: document.querySelector('[data-model-library]')?.dataset.modelCount ?? null,
        modelCards: document.querySelectorAll('[data-model-library] .appearance-card').length,
        modelOn: document.querySelectorAll('[data-model-library] .appearance-card.is-on').length,
        radioOn: document.querySelectorAll('.bgm-card.is-on, .media-card.is-on, .splash-card.is-on, .intro-card.is-on, .appearance-card.is-on').length,
      }))()`);
      panelRows.push(row);
      const noteOk = slug === 'rhythm3d' ? (row.note ?? '').includes('菜单循环 BGM') : row.note === null;
      add(`模板 ${slug}：配乐面板就绪（59 卡 + 默认选中 + 可点选 + 文案通用）`, row.kind === 'ready' && row.cards === 59 && row.on === 1 && row.onId === '' && row.hasPick && row.cfgAssets === null && row.val.includes('20 款模板可用') && noteOk, JSON.stringify({ kind: row.kind, cards: row.cards, onId: row.onId, note: row.note }));
      add(
        `模板 ${slug}：7 个外观素材库槽位就绪（图标/启动屏/片头40/片尾/转场/主题底纹/摆件 全部图片卡片 + 默认卡，每槽仅 1 张选中）`,
        row.iconLib === 'ready' && row.iconCount === '20' && row.iconCards === 21 && row.iconOn === 1 && row.splashLib === 'ready' && row.splashCount === '20' && row.splashCards === 21 && row.splashOn === 1 && row.introLib === 'ready' && row.introCount === '40' && row.introMasterCount === '20' && row.introCards === 41 && row.introOn === 1 && row.outroLib === 'ready' && row.outroCount === '20' && row.outroCards === 21 && row.outroOn === 1 && row.transitionLib === 'ready' && row.transitionCount === '20' && row.transitionCards === 21 && row.transitionOn === 1 && row.themeLib === 'ready' && row.themeCount === '20' && row.themeCards === 21 && row.themeOn === 1 && row.modelLib === 'ready' && row.modelCount === '20' && row.modelCards === 21 && row.modelOn === 1 && row.radioOn === 8,
        JSON.stringify({ icon: [row.iconCards, row.iconOn], splash: [row.splashCards, row.splashOn], intro: [row.introCount, row.introMasterCount, row.introCards, row.introOn], outro: [row.outroCards, row.outroOn], transition: [row.transitionCards, row.transitionOn], theme: [row.themeCards, row.themeOn], model: [row.modelCards, row.modelOn], radioOn: row.radioOn }),
      );
    }
    report.panels = panelRows;

    // 2) 20 款 app dist JS 均包含 studio-selected.mp3 接线
    const wiring = [];
    for (const slug of ALL_TEMPLATES) {
      const assetsDir = path.join(REPO, 'apps', slug, 'dist', 'assets');
      const jsFiles = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir).filter((f) => f.endsWith('.js')) : [];
      const js = jsFiles.map((f) => fs.readFileSync(path.join(assetsDir, f), 'utf8')).join('\n');
      const custom = ['room-decor', 'rhythm3d', 'hidden3d', 'idle-mine3d', 'kart-lap', 'rogue3d'].includes(slug);
      wiring.push({ slug, jsFiles: jsFiles.length, hasSelected: js.includes('studio-selected.mp3') && (custom || js.includes('bgm-studio-selected')) });
    }
    add('20 款 app 的 dist JS 均含 studio-selected.mp3 自选配乐接线', wiring.every((w) => w.hasSelected), JSON.stringify(wiring.filter((w) => !w.hasSelected)));
    report.wiring = wiring;

    // 3) match3-3d：选择卡片 → 配置/高亮/试听 → 单文件 + PWA 导出字节校验
    await page.evalJson(`(() => { window.__studio.setTemplate('match3-3d'); window.__studio.goStep(2); window.__studio.setCompliance(true); return true; })()`);
    await sleep(450);
    const dl1 = path.join(tmp, 'dl1');
    await fsp.mkdir(dl1);
    await conn.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl1, eventsEnabled: true });
    const exp1 = await page.evalJson(`window.__studio.exportForm('single')`);
    const f1 = await waitDownload(dl1);
    const size1 = fs.statSync(f1).size;
    add('match3-3d 默认配乐单文件导出成功', !exp1?.error && size1 > 0, `${exp1?.filename} · ${size1} B`);

    await page.evalJson(`(() => { document.querySelector('[data-bgm-id=${JSON.stringify(PICK)}]').click(); return true; })()`);
    await sleep(400);
    const picked = await page.evalJson(`(() => ({
      assets: window.__studio.getConfig().assets ?? null,
      on: document.querySelectorAll('.bgm-card.is-on').length,
      onId: document.querySelector('.bgm-card.is-on')?.dataset.bgmId ?? null,
      audioSrc: document.querySelector('.bgm-preview audio')?.getAttribute('src') ?? null,
      audioOk: null,
    }))()`);
    if (picked.audioSrc) {
      picked.audioOk = await page.evalJson(`fetch(${JSON.stringify('http://127.0.0.1:' + new URL(server.url).port + '/' + picked.audioSrc.replace(/^\.\//, ''))}).then(r => r.ok && r.headers.get('content-type'))`);
    }
    add('点击卡片后 GameConfig.assets.bgm 写入所选 id 且高亮切换', picked.assets?.bgm === PICK && picked.on === 1 && picked.onId === PICK, JSON.stringify({ assets: picked.assets, on: picked.on, onId: picked.onId }));
    add('试听 audio 指向 ./games/hoops/... 且可访问', !!picked.audioSrc && picked.audioSrc.includes('/games/hoops/') && !!picked.audioOk, `${picked.audioSrc} · ${picked.audioOk}`);

    const dl2 = path.join(tmp, 'dl2');
    await fsp.mkdir(dl2);
    await conn.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl2, eventsEnabled: true });
    const exp2 = await page.evalJson(`window.__studio.exportForm('single')`);
    const f2 = await waitDownload(dl2);
    const size2 = fs.statSync(f2).size;
    const srcBytes = fs.readFileSync(path.join(REPO, 'apps', 'hoops', 'dist', 'assets', 'audio', 'bgm-street-neon.mp3'));
    add('match3-3d 选择后单文件导出成功且体积包含所选曲目（比默认多约 1.3–1.7 MB）', !exp2?.error && size2 - size1 > 1000 * 1000 && size2 - size1 < 2 * 1024 * 1024, `default=${size1} B → selected=${size2} B（Δ ${((size2 - size1) / 1024).toFixed(0)} KB）`);

    const dl3 = path.join(tmp, 'dl3');
    await fsp.mkdir(dl3);
    await conn.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl3, eventsEnabled: true });
    const exp3 = await page.evalJson(`window.__studio.exportForm('pwa')`);
    const f3 = await waitDownload(dl3);
    const byName = unzip(fs.readFileSync(f3));
    const embedded = byName.get('assets/audio/bgm/studio-selected.mp3')?.data;
    const swList = JSON.parse(byName.get('sw-assets.json')?.data?.toString('utf8') ?? '[]');
    const cfgJs = byName.get('game-config.js')?.data?.toString('utf8') ?? '';
    const idxHtml = byName.get('index.html')?.data?.toString('utf8') ?? '';
    add('match3-3d PWA zip 含 studio-selected.mp3 且字节与源曲逐字节一致', !!embedded && embedded.equals(srcBytes), `embedded=${embedded?.length ?? 0} B · source=${srcBytes.length} B`);
    add('match3-3d sw-assets.json 预缓存清单补入 ./assets/audio/bgm/studio-selected.mp3', swList.includes('./assets/audio/bgm/studio-selected.mp3'), `entries=${swList.length}`);
    add('match3-3d game-config.js 携带 assets.bgm，index.html 为白标标题', cfgJs.includes(PICK) && cfgJs.includes('"assets"') && idxHtml.includes('<title>'), `cfg=${cfgJs.length} B`);
    report.exports = { defaultSingleBytes: size1, selectedSingleBytes: size2, pwaZipBytes: fs.statSync(f3).size, pwaEntries: byName.size };

    // 4) 代表模板：lane-runner（AudioDirector 直用 BGM_URLS）与 rhythm3d（自研 WebAudio，仅替换菜单 BGM）
    for (const slug of ['lane-runner', 'rhythm3d']) {
      await page.evalJson(`(() => { window.__studio.setTemplate('${slug}'); window.__studio.goStep(2); window.__studio.setCompliance(true); return true; })()`);
      await sleep(450);
      const d0 = path.join(tmp, `dl-${slug}-default`);
      await fsp.mkdir(d0);
      await conn.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: d0, eventsEnabled: true });
      const e0 = await page.evalJson(`window.__studio.exportForm('single')`);
      const f0 = await waitDownload(d0);
      const b0 = fs.readFileSync(f0);
      await page.evalJson(`(() => { document.querySelector('[data-bgm-id=${JSON.stringify(PICK)}]').click(); return true; })()`);
      await sleep(350);
      const pickedRow = await page.evalJson(`(() => ({ assets: window.__studio.getConfig().assets ?? null, onId: document.querySelector('.bgm-card.is-on')?.dataset.bgmId ?? null }))()`);
      const d1 = path.join(tmp, `dl-${slug}-selected`);
      await fsp.mkdir(d1);
      await conn.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: d1, eventsEnabled: true });
      const e1 = await page.evalJson(`window.__studio.exportForm('single')`);
      const f1 = await waitDownload(d1);
      const b1 = fs.readFileSync(f1);
      const html0 = b0.toString('utf8');
      const html1 = b1.toString('utf8');
      const payloadKey = '"assets/audio/bgm/studio-selected.mp3":{"mime"';
      add(`${slug}：选择素材库 BGM 写入配置并导出单文件（体积增加且内嵌 studio-selected.mp3）`, pickedRow.assets?.bgm === PICK && pickedRow.onId === PICK && !e0?.error && !e1?.error && b1.length - b0.length > 1000 * 1000 && b1.length - b0.length < 2 * 1024 * 1024 && html1.includes(payloadKey) && !html0.includes(payloadKey), `default=${b0.length} → selected=${b1.length}（Δ ${((b1.length - b0.length) / 1024).toFixed(0)} KB）`);
      report.exports[`single:${slug}`] = { defaultBytes: b0.length, selectedBytes: b1.length };
      // 恢复默认，避免影响下一模板
      await page.evalJson(`(() => { document.querySelector('[data-bgm-id=""]').click(); return true; })()`);
      await sleep(300);
    }

    report.errors = { exceptions: buckets.exceptions.slice(0, 5), consoleErrors: buckets.consoleErrors.slice(0, 5) };
    add('页面零未捕获异常、零控制台错误', buckets.exceptions.length === 0 && buckets.consoleErrors.length === 0, `exceptions=${buckets.exceptions.length} consoleErrors=${buckets.consoleErrors.length}`);
  });
} catch (err) {
  report.errors.push(String(err?.stack ?? err));
  add('探针执行未抛异常', false, String(err?.message ?? err));
} finally {
  await server.close?.();
  await new Promise((r) => setTimeout(r, 100));
}
report.finishedAt = new Date().toISOString();
report.passed = checks.filter((c) => c.ok).length;
report.total = checks.length;
fs.mkdirSync(PROBES, { recursive: true });
fs.writeFileSync(REPORT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(`[studio-library-probe] ${report.passed}/${report.total} → ${REPORT}`);
if (report.passed !== report.total) process.exitCode = 1;
fs.rmSync(tmp, { recursive: true, force: true });
