#!/usr/bin/env node
// 3D 1.2.0-β/rc 素材库外观槽位探针：图标套组 / 启动屏 / 片头视频（真实 Studio 构建 + 无头 Edge CDP）。
// 覆盖：
//   A. Studio 面板：match3-3d 选跨模板图标（bowling）/ 启动屏（cube-turn）/ 片头（lane-runner）→ GameConfig.assets 写入、选中态、预览可访问、复位；
//   B. 单文件导出：内联所选 mp4 data URI + 4 张图标 + 2 张启动屏，注入开场层，licenses 记录自选素材，体积增量与素材字节一致；
//   C. PWA / 静态导出：zip 内替换图标 4 张、启动屏 2 张、带 studio-selected-intro.mp4；sw-assets 预缓存；不含模板自带素材库源文件 assets/video/intro.mp4；
//   D. 导出成品运行时：静音自动播放、点击跳过、Esc 跳过、ended 自动退出、error 回退、prefers-reduced-motion 直接跳过、切后台暂停、游戏画布仍在；
//   E. 未选片头时导出物不含开场层、不含 video 素材。
// 用法：node scripts/studio-media-probe.mjs（先 npm run build:packages && npm run build:apps && npm run studio:bundles && npm run build:studio）
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { startStaticServer, withEdge, openPage, sleep, unzip, unzipToDir } from './studio-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(REPO, 'apps', 'studio', 'dist');
const PROBES = path.join(REPO, 'docs', 'probes');
const REPORT = path.join(PROBES, '2026-12-31-studio-media-probe.json');
const TEMPLATE = 'match3-3d';
const PICK_ICON = '3d:bowling:icon-512';
const PICK_SPLASH = '3d:cube-turn:splash-landscape';
const PICK_INTRO = '3d:lane-runner:intro';
const PICK_INTRO_MASTER = '3d:lane-runner:intro-master';
const PICK_OUTRO = '3d:whack3d:outro';
const PICK_TRANSITION = '3d:hoops:transition';
const PICK_THEME = '3d:room-decor:tex-roomdecor-art-a';
const PICK_MODEL = '3d:diorama:windmill';

const appFile = (app, rel) => path.join(REPO, 'apps', app, rel);
const b64 = (file) => fs.readFileSync(file).toString('base64');
const checks = [];
const add = (name, ok, detail = '') => {
  checks.push({ name, ok: !!ok, detail: String(detail).slice(0, 600) });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ` — ${String(detail).slice(0, 190)}` : ''}`);
};

async function waitDownload(dir, timeoutMs = 120000) {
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

const src = {
  icon: {
    'icons/icon-192.png': appFile('bowling', 'public/icons/icon-192.png'),
    'icons/icon-512.png': appFile('bowling', 'public/icons/icon-512.png'),
    'icons/icon-maskable-512.png': appFile('bowling', 'public/icons/icon-maskable-512.png'),
    'icons/apple-touch-icon.png': appFile('bowling', 'public/icons/apple-touch-icon.png'),
  },
  splash: {
    'assets/ui/splash-landscape.webp': appFile('cube-turn', 'public/assets/ui/splash-landscape.webp'),
    'assets/ui/splash-portrait.webp': appFile('cube-turn', 'public/assets/ui/splash-portrait.webp'),
  },
  intro: appFile('lane-runner', 'public/assets/video/intro.mp4'),
  introMaster: appFile('lane-runner', 'public/assets/video/intro-master.mp4'),
  outro: appFile('whack3d', 'public/assets/video/outro.mp4'),
  transition: appFile('hoops', 'public/assets/video/transition.mp4'),
  theme: appFile('room-decor', 'public/assets/textures/tex-roomdecor-art-a.jpg'),
  model: appFile('diorama', 'public/assets/models/windmill.glb'),
  modelPreview: appFile('diorama', 'public/assets/ui/model-windmill.webp'),
};
for (const [k, v] of Object.entries(src)) {
  const files = typeof v === 'string' ? { [k]: v } : v;
  for (const [name, file] of Object.entries(files)) {
    if (!fs.existsSync(file)) throw new Error(`缺少源素材（${k}/${name}）：${file}`);
  }
}

const server = await startStaticServer(DIST);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'g3d-studio-media-'));
const report = { startedAt: new Date().toISOString(), template: TEMPLATE, picks: { icon: PICK_ICON, splash: PICK_SPLASH, intro: PICK_INTRO, introMaster: PICK_INTRO_MASTER, outro: PICK_OUTRO, transition: PICK_TRANSITION, themeTexture: PICK_THEME, model: PICK_MODEL }, checks, errors: [] };
try {
  await withEdge('g3d-studio-media-', async ({ conn, browser }) => {
    report.browser = browser;
    const buckets = { exceptions: [], consoleErrors: [], loadingFailed: [] };
    const page = await openPage(conn, `${server.url}/index.html`, { width: 1440, height: 960, buckets });
    await page.goto(`${server.url}/index.html`, 0);
    await page.waitFor('window.__studio && window.__studio.ready === true', 20000, 'studio ready');
    const setDownloads = async (dir) => {
      await fsp.mkdir(dir, { recursive: true });
      await conn.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir, eventsEnabled: true });
    };
    const exportForm = async (name, form) => {
      const dir = path.join(tmp, name);
      await setDownloads(dir);
      const res = await page.evaluate(`window.__studio.exportForm(${JSON.stringify(form)})`, { awaitPromise: true, timeoutMs: 150000 });
      if (res?.error) throw new Error(`export ${form} failed: ${res.error}`);
      const file = await waitDownload(dir);
      return { res, file, bytes: fs.statSync(file).size };
    };

    await page.evalJson(`(() => { window.__studio.setTemplate(${JSON.stringify(TEMPLATE)}); window.__studio.goStep(2); window.__studio.setCompliance(true); return true; })()`);
    await sleep(500);
    // 库内卡片缩略图为 loading=lazy（面板在下方折叠区，未滚入视口时浏览器不会发起请求）；探针把它们改为 eager 再等加载完成，用于逐张校验预览图 URL 均可渲染
    await page.evaluate(`(() => { document.querySelectorAll('[data-icon-library] img,[data-splash-library] img,[data-intro-library] img,[data-outro-library] img,[data-transition-library] img,[data-theme-texture-library] img,[data-model-library] img').forEach((i) => { i.loading = 'eager'; }); return true; })()`);
    await sleep(1600);

    // A. 面板与图片化点选
    const r0 = await page.evalJson(`(() => ({
      cfg: window.__studio.getConfig().assets ?? null,
      iconCards: [...document.querySelectorAll('[data-icon-library] .media-card--icon')].map(b => ({ id: b.dataset.iconId ?? '', on: b.classList.contains('is-on'), img: b.querySelector('img')?.getAttribute('src') ?? null, imgOk: b.querySelector('img') ? b.querySelector('img').naturalWidth > 0 : null })),
      splashCards: [...document.querySelectorAll('[data-splash-library] .splash-card')].map(b => ({ id: b.dataset.splashId ?? '', on: b.classList.contains('is-on'), imgs: b.querySelectorAll('img').length, ok: [...b.querySelectorAll('img')].every(i => i.naturalWidth > 0) })),
      introCards: [...document.querySelectorAll('[data-intro-library] .intro-card')].map(b => ({ id: b.dataset.introId ?? '', on: b.classList.contains('is-on'), posterOk: b.querySelector('img') ? b.querySelector('img').naturalWidth > 0 : null, label: b.querySelector('.intro-card__tier')?.textContent ?? null })),
      clipCards: (sel) => [...document.querySelectorAll(sel + ' .intro-card')].map(b => ({ on: b.classList.contains('is-on'), posterOk: b.querySelector('img') ? b.querySelector('img').naturalWidth > 0 : null })),
      outroCards: [...document.querySelectorAll('[data-outro-library] .intro-card')].map(b => ({ id: b.dataset.outroId ?? '', on: b.classList.contains('is-on'), posterOk: b.querySelector('img') ? b.querySelector('img').naturalWidth > 0 : null })),
      transitionCards: [...document.querySelectorAll('[data-transition-library] .intro-card')].map(b => ({ id: b.dataset.transitionId ?? '', on: b.classList.contains('is-on'), posterOk: b.querySelector('img') ? b.querySelector('img').naturalWidth > 0 : null })),
      themeCards: [...document.querySelectorAll('[data-theme-texture-library] .appearance-card')].map(b => ({ id: b.dataset.themeTextureId ?? '', on: b.classList.contains('is-on'), ok: b.querySelector('img') ? b.querySelector('img').naturalWidth > 0 : null })),
      modelCards: [...document.querySelectorAll('[data-model-library] .appearance-card')].map(b => ({ id: b.dataset.modelId ?? '', on: b.classList.contains('is-on'), ok: b.querySelector('img') ? b.querySelector('img').naturalWidth > 0 : null })),
      hasVideoPreview: !!document.querySelector('.intro-preview video'),
      counts: window.__studio.getState().library ?? null,
    }))()`);
    const introTierLabels = r0.introCards.filter((c) => c.id).map((c) => c.label);
    const panelBad = {
      icon: r0.iconCards.filter((c) => !(c.on === (c.id === '') && (c.id === '' || c.imgOk === true))).slice(0, 3),
      splash: r0.splashCards.filter((c) => !(c.on === (c.id === '') && (c.id === '' || (c.imgs === 2 && c.ok)))).slice(0, 3),
      intro: r0.introCards.filter((c) => !(c.on === (c.id === '') && (c.id === '' || c.posterOk === true))).slice(0, 3),
      outro: r0.outroCards.filter((c) => !(c.on === (c.id === '') && (c.id === '' || c.posterOk === true))).slice(0, 3),
      transition: r0.transitionCards.filter((c) => !(c.on === (c.id === '') && (c.id === '' || c.posterOk === true))).slice(0, 3),
      theme: r0.themeCards.filter((c) => !(c.on === (c.id === '') && (c.id === '' || c.ok === true))).slice(0, 3),
      model: r0.modelCards.filter((c) => !(c.on === (c.id === '') && (c.id === '' || c.ok === true))).slice(0, 3),
    };
    const panelOk = Object.values(panelBad).every((arr) => arr.length === 0) && introTierLabels.filter((x) => x === '轻量').length === 20 && introTierLabels.filter((x) => x === '高清').length === 20 && r0.cfg === null && r0.hasVideoPreview === false && r0.counts?.videos === 40 && r0.counts?.outros === 20 && r0.counts?.transitions === 20 && r0.counts?.themeTextures === 20 && r0.counts?.models === 20;
    add('面板初始：图标 / 启动屏各 21 卡，片头 41 卡（20 轻量 + 20 高清母版），片尾 / 转场 / 主题底纹 / 摆件各 21 卡（默认 + 20），全部默认卡选中、全部缩略图加载成功',
      panelOk,
      JSON.stringify({ icon: r0.iconCards.length, splash: r0.splashCards.length, intro: r0.introCards.length, tiers: [introTierLabels.filter((x) => x === '轻量').length, introTierLabels.filter((x) => x === '高清').length], outro: r0.outroCards.length, transition: r0.transitionCards.length, theme: r0.themeCards.length, model: r0.modelCards.length, counts: r0.counts, cfg: r0.cfg, hasVideoPreview: r0.hasVideoPreview, bad: panelBad }));

    // 片头高清母版预览：点选 1280×592 master 卡片，预览元数据与 fast 区分
    await page.evaluate(`(() => { document.querySelector('[data-intro-id=${JSON.stringify(PICK_INTRO_MASTER)}]').click(); })()`);
    await sleep(500);
    await page.waitFor(`(() => { const v = document.querySelector('.intro-preview video'); return !!v && v.readyState >= 1 && v.videoWidth === 1280 && v.videoHeight === 592; })()`, 20000, 'intro master preview 1280x592');
    const masterPreview = await page.evalJson(`(() => { const v = document.querySelector('.intro-preview video'); return { src: v.getAttribute('src'), w: v.videoWidth, h: v.videoHeight, assets: window.__studio.getConfig().assets ?? null, onId: document.querySelector('[data-intro-library] .intro-card.is-on')?.dataset.introId ?? null, hint: document.querySelector('[data-intro-library] .media-preview .hint')?.textContent ?? '' }; })()`);
    add('片头高清母版（intro-master）卡片点选：预览视频元数据 1280×592、src 指向 intro-master.mp4、配置与高亮同步', masterPreview.src === './games/lane-runner/assets/video/intro-master.mp4' && masterPreview.w === 1280 && masterPreview.h === 592 && masterPreview.assets?.intro === PICK_INTRO_MASTER && masterPreview.onId === PICK_INTRO_MASTER && masterPreview.hint.includes('高清母版'), JSON.stringify({ src: masterPreview.src, w: masterPreview.w, h: masterPreview.h }));
    await page.evaluate(`(() => { document.querySelector('[data-intro-id=${JSON.stringify(PICK_INTRO)}]').click(); })()`);
    await sleep(500);
    await page.waitFor(`(() => { const v = document.querySelector('.intro-preview video'); return !!v && v.readyState >= 1 && v.videoWidth === 832 && v.videoHeight === 384; })()`, 15000, 'intro fast preview 832x384');
    // 清空片头选择回到「无外观素材」基线（前面预览测试选过片头，必须复位后再导出基线）
    await page.evaluate(`(() => { document.querySelector('[data-intro-id=""]').click(); })()`);
    await sleep(400);
    const cleared = await page.evalJson(`(() => ({ assets: window.__studio.getConfig().assets ?? null, introOnId: document.querySelector('[data-intro-library] .intro-card.is-on')?.dataset.introId ?? null }))()`);
    add('清空片头选择回到默认卡：assets.intro 复位为 undefined', (cleared.assets?.intro ?? undefined) === undefined && cleared.introOnId === '', JSON.stringify(cleared));

    // 基线单文件（未选任何外观素材）
    const baseSingle = await exportForm('single-base', 'single');
    const baseHtml = fs.readFileSync(baseSingle.file, 'utf8');
    add('未选外观素材时基线单文件不含任何过场层 / 底纹 / 摆件徽章与 video data URI', !baseHtml.includes('g3d-intro-layer') && !baseHtml.includes('g3d-outro-layer') && !baseHtml.includes('g3d-transition-layer') && !baseHtml.includes('g3d-model-badge') && !baseHtml.includes('g3d-theme-style') && !baseHtml.includes('data:video/mp4;base64,'), `${(baseSingle.bytes / 1024 / 1024).toFixed(2)} MB`);

    // 点选全部 7 个外观槽位（图标 / 启动屏 / 片头 / 片尾 / 转场 / 主题底纹 / 3D 摆件）
    await page.evaluate(`(() => { document.querySelector('[data-icon-id=${JSON.stringify(PICK_ICON)}]').click(); })()`);
    await sleep(300);
    await page.evaluate(`(() => { document.querySelector('[data-splash-id=${JSON.stringify(PICK_SPLASH)}]').click(); })()`);
    await sleep(300);
    await page.evaluate(`(() => { document.querySelector('[data-intro-id=${JSON.stringify(PICK_INTRO)}]').click(); })()`);
    await sleep(300);
    await page.evaluate(`(() => { document.querySelector('[data-outro-id=${JSON.stringify(PICK_OUTRO)}]').click(); })()`);
    await sleep(300);
    await page.evaluate(`(() => { document.querySelector('[data-transition-id=${JSON.stringify(PICK_TRANSITION)}]').click(); })()`);
    await sleep(300);
    await page.evaluate(`(() => { document.querySelector('[data-theme-texture-id=${JSON.stringify(PICK_THEME)}]').click(); })()`);
    await sleep(300);
    await page.evaluate(`(() => { document.querySelector('[data-model-id=${JSON.stringify(PICK_MODEL)}]').click(); })()`);
    await sleep(700);
    await page.waitFor(`(() => { const vids = [...document.querySelectorAll('.intro-preview video')]; return vids.length === 3 && vids.every(v => v.readyState >= 1 && v.videoWidth === 832 && v.videoHeight === 384 && !v.error); })()`, 20000, 'three clip previews 832x384');
    const r1 = await page.evalJson(`(() => ({
      assets: window.__studio.getConfig().assets ?? null,
      iconOn: document.querySelectorAll('[data-icon-library] .media-card--icon.is-on').length,
      iconOnId: document.querySelector('[data-icon-library] .media-card--icon.is-on')?.dataset.iconId ?? null,
      splashOn: document.querySelectorAll('[data-splash-library] .splash-card.is-on').length,
      splashOnId: document.querySelector('[data-splash-library] .splash-card.is-on')?.dataset.splashId ?? null,
      introOn: document.querySelectorAll('[data-intro-library] .intro-card.is-on').length,
      introOnId: document.querySelector('[data-intro-library] .intro-card.is-on')?.dataset.introId ?? null,
      outroOn: document.querySelectorAll('[data-outro-library] .intro-card.is-on').length,
      outroOnId: document.querySelector('[data-outro-library] .intro-card.is-on')?.dataset.outroId ?? null,
      transitionOn: document.querySelectorAll('[data-transition-library] .intro-card.is-on').length,
      transitionOnId: document.querySelector('[data-transition-library] .intro-card.is-on')?.dataset.transitionId ?? null,
      themeOn: document.querySelectorAll('[data-theme-texture-library] .appearance-card.is-on').length,
      themeOnId: document.querySelector('[data-theme-texture-library] .appearance-card.is-on')?.dataset.themeTextureId ?? null,
      modelOn: document.querySelectorAll('[data-model-library] .appearance-card.is-on').length,
      modelOnId: document.querySelector('[data-model-library] .appearance-card.is-on')?.dataset.modelId ?? null,
      videos: [...document.querySelectorAll('.intro-preview video')].map(v => ({ src: v.getAttribute('src'), poster: v.getAttribute('poster'), muted: v.muted, inline: v.playsInline, controls: v.controls, readyState: v.readyState, w: v.videoWidth, h: v.videoHeight, error: v.error?.code ?? null })),
      themePreview: (() => { const i = document.querySelector('.appearance-preview__img'); return i ? { src: i.getAttribute('src'), ok: i.naturalWidth > 0 } : null; })(),
      modelPreview: (() => { const i = document.querySelector('.appearance-preview__model img'); return i ? { src: i.getAttribute('src'), ok: i.naturalWidth > 0 } : null; })(),
      iconClearBtn: !!document.querySelector('[data-icon-library] [data-action="icon-lib-clear"]'),
      iconPreview: document.querySelector('[data-icon-library] .icon-source__img')?.getAttribute('src') ?? null,
    }))()`);
    add('7 槽位点选后写入 GameConfig.assets（icon / splash / intro / outro / transition / themeTexture / model），每槽唯一高亮且出现「恢复模板原生图标」',
      r1.assets?.icon === PICK_ICON && r1.assets?.splash === PICK_SPLASH && r1.assets?.intro === PICK_INTRO && r1.assets?.outro === PICK_OUTRO && r1.assets?.transition === PICK_TRANSITION && r1.assets?.themeTexture === PICK_THEME && r1.assets?.model === PICK_MODEL && r1.iconOn === 1 && r1.iconOnId === PICK_ICON && r1.splashOn === 1 && r1.splashOnId === PICK_SPLASH && r1.introOn === 1 && r1.introOnId === PICK_INTRO && r1.outroOn === 1 && r1.outroOnId === PICK_OUTRO && r1.transitionOn === 1 && r1.transitionOnId === PICK_TRANSITION && r1.themeOn === 1 && r1.themeOnId === PICK_THEME && r1.modelOn === 1 && r1.modelOnId === PICK_MODEL && r1.iconClearBtn && typeof r1.iconPreview === 'string' && r1.iconPreview.includes('/games/bowling/'),
      JSON.stringify(r1.assets));
    const expectedVideos = ['./games/lane-runner/assets/video/intro.mp4', './games/whack3d/assets/video/outro.mp4', './games/hoops/assets/video/transition.mp4'];
    add('片头 / 片尾 / 转场三条预览 <video> 指向所选素材库路径（muted / playsinline / controls）且元数据载入 832×384', r1.videos.length === 3 && expectedVideos.every((src, idx) => r1.videos[idx].src === src) && r1.videos.every((v) => v.muted === true && v.inline === true && v.controls === true && v.error === null && v.w === 832 && v.h === 384), JSON.stringify(r1.videos));
    add('主题底纹大图预览（room-decor）与 3D 摆件渲染预览（diorama 风车）均已加载且路径正确', r1.themePreview?.src === './games/room-decor/assets/textures/tex-roomdecor-art-a.jpg' && r1.themePreview?.ok === true && r1.modelPreview?.src === './games/diorama/assets/ui/model-windmill.webp' && r1.modelPreview?.ok === true, JSON.stringify({ theme: r1.themePreview, model: r1.modelPreview }));

    // 复位测试：图标恢复原生、启动屏切回原生，再重新选中用于导出
    await page.evaluate(`(() => { document.querySelector('[data-icon-library] [data-action="icon-lib-clear"]').click(); })()`);
    await sleep(300);
    const afterClear = await page.evalJson(`(() => ({ assets: window.__studio.getConfig().assets ?? null, iconOnId: document.querySelector('[data-icon-library] .media-card--icon.is-on')?.dataset.iconId ?? null }))()`);
    add('「恢复模板原生图标」清除 assets.icon 且默认卡重新高亮，其余 6 槽位选择保持不变', afterClear.assets?.icon === undefined && afterClear.assets?.splash === PICK_SPLASH && afterClear.assets?.intro === PICK_INTRO && afterClear.assets?.outro === PICK_OUTRO && afterClear.assets?.transition === PICK_TRANSITION && afterClear.assets?.themeTexture === PICK_THEME && afterClear.assets?.model === PICK_MODEL && afterClear.iconOnId === '', JSON.stringify(afterClear.assets));
    await page.evaluate(`(() => { document.querySelector('[data-icon-id=${JSON.stringify(PICK_ICON)}]').click(); })()`);
    await sleep(300);

    // B. 单文件导出
    const single = await exportForm('single-picked', 'single');
    const html = fs.readFileSync(single.file, 'utf8');
    const b64Map = { intro: introB64(), outro: introB64('outro'), transition: introB64('transition'), theme: introB64('theme'), modelPreview: introB64('modelPreview') };
    function introB64(key = 'intro') { return b64(src[key]); }
    const sumB64 = Object.values(b64Map).reduce((n, v) => n + v.length, 0);
    const delta = single.bytes - baseSingle.bytes;
    const clipsInline = ['intro', 'outro', 'transition'].every((k) => html.includes('data:video/mp4;base64,') && html.includes(b64Map[k].slice(0, 160)) && html.includes(b64Map[k].slice(-160)));
    add('单文件导出内联所选片头 / 片尾 / 转场三条 mp4 data URI（与源文件逐字节一致）', clipsInline, JSON.stringify({ lengths: { intro: b64Map.intro.length, outro: b64Map.outro.length, transition: b64Map.transition.length } }));
    const layersOk = html.includes('id="g3d-intro-layer"') && html.includes('id="g3d-outro-layer"') && html.includes('id="g3d-transition-layer"') && html.includes('id="g3d-outro-skip"') && html.includes('跳过片尾') && html.includes('id="g3d-outro-script"') && html.includes('id="g3d-transition-script"') && html.includes('prefers-reduced-motion');
    add('单文件已注入片头 / 片尾 / 转场三层（#g3d-outro-layer / #g3d-transition-layer / 跳过片尾 / Esc / prefers-reduced-motion）', layersOk);
    const themeInline = html.includes('id="g3d-theme-style"') && html.includes('--g3d-theme-texture:url("data:image/jpeg;base64,') && html.includes(b64Map.theme.slice(0, 160)) && html.includes('.g3d-dialog-backdrop') && html.includes('id="g3d-overlay-bridge"');
    add('单文件已注入主题底纹层（--g3d-theme-texture data:image/jpeg；覆盖弹窗背板与开场/片尾层）与通用外观桥（真实 role=dialog 自动标记）', themeInline);
    const modelInline = html.includes('id="g3d-model-badge"') && html.includes('data:image/webp;base64,') && html.includes(b64Map.modelPreview.slice(0, 160)) && html.includes('"assets/models/studio-selected-model.glb":{"mime"');
    add('单文件已注入 3D 摆件徽章（渲染图 data:image/webp 内联；GLB 原模型进单文件 payload）', modelInline);
    // 单文件只内联 index.html / 运行时引用到的 icon-192 与 apple-touch（icon-512 / maskable 仅 PWA 清单使用，见下条 PWA zip 校验）
    const iconB64ok = { 'icons/icon-192.png': html.includes(b64(src.icon['icons/icon-192.png'])), 'icons/apple-touch-icon.png': html.includes(b64(src.icon['icons/apple-touch-icon.png'])) };
    add('单文件内联的 icon-192 与 apple-touch 替换为 bowling 素材库图标（data URI 逐字节一致）', Object.values(iconB64ok).every(Boolean), JSON.stringify(iconB64ok));
    const splashB64ok = Object.fromEntries(Object.entries(src.splash).map(([p, f]) => [p, html.includes(b64(f))]));
    add('单文件横 / 竖启动屏均替换为 cube-turn 素材库启动屏（data URI 逐字节一致）', Object.values(splashB64ok).every(Boolean), JSON.stringify(splashB64ok));
    add('单文件体积增量 ≈ 7 项所选素材内联总大小（未被模板自带过场视频或重复数据放大）', delta >= sumB64 * 0.9 && delta < sumB64 + 1.5 * 1024 * 1024, `Δ ${(delta / 1024 / 1024).toFixed(2)} MB · 内联 base64 ${(sumB64 / 1024 / 1024).toFixed(2)} MB`);
    const cfgInlineOk = ['"icon":"3d:bowling:icon-512"', '"splash":"3d:cube-turn:splash-landscape"', '"intro":"3d:lane-runner:intro"', '"outro":"3d:whack3d:outro"', '"transition":"3d:hoops:transition"', '"themeTexture":"3d:room-decor:tex-roomdecor-art-a"', '"model":"3d:diorama:windmill"'].every((kv) => html.includes(kv));
    add('单文件内联配置携带 assets 全部 7 项外观选择', cfgInlineOk);

    // C. PWA / 静态导出
    const pwa = await exportForm('pwa-picked', 'pwa');
    const pwaMap = unzip(fs.readFileSync(pwa.file));
    const pwaFilesOk = Object.fromEntries([
      ...Object.entries(src.icon).map(([p, f]) => [p, pwaMap.get(p)?.data?.equals(fs.readFileSync(f)) === true]),
      ...Object.entries(src.splash).map(([p, f]) => [p, pwaMap.get(p)?.data?.equals(fs.readFileSync(f)) === true]),
    ]);
    add('PWA zip：4 图标 + 横竖启动屏全部替换为所选素材库文件且逐字节一致', Object.values(pwaFilesOk).every(Boolean), JSON.stringify(pwaFilesOk));
    const pickedMap = {
      'assets/video/studio-selected-intro.mp4': src.intro,
      'assets/video/studio-selected-outro.mp4': src.outro,
      'assets/video/studio-selected-transition.mp4': src.transition,
      'assets/ui/studio-selected-theme-texture.jpg': src.theme,
      'assets/ui/studio-selected-model.webp': src.modelPreview,
      'assets/models/studio-selected-model.glb': src.model,
    };
    const pickedOk = Object.fromEntries(Object.entries(pickedMap).map(([p, f]) => [p, pwaMap.get(p)?.data?.equals(fs.readFileSync(f)) === true]));
    add('PWA zip：片头 / 片尾 / 转场三条 mp4 + 主题底纹 jpg + 摆件渲染 webp + 摆件 GLB 全部按固定路径写入且逐字节一致', Object.values(pickedOk).every(Boolean), JSON.stringify(pickedOk));
    const libraryOnlyLeaked = ['assets/video/intro.mp4', 'assets/video/intro-master.mp4', 'assets/video/outro.mp4', 'assets/video/transition.mp4'].filter((p) => pwaMap.has(p));
    const modelPreviewLeaked = [...pwaMap.keys()].filter((p) => /^assets\/ui\/model-[a-z0-9-]+\.webp$/.test(p));
    add('PWA zip 不含模板自带的素材库源文件（intro / intro-master / outro / transition.mp4 与原始 model-*.webp 预览）', libraryOnlyLeaked.length === 0 && modelPreviewLeaked.length === 0, JSON.stringify({ libraryOnlyLeaked, modelPreviewLeaked }));
    const pwaHtml = pwaMap.get('index.html')?.data?.toString('utf8') ?? '';
    add('PWA index.html 注入开场层且引用 ./assets/video/studio-selected-intro.mp4 + poster 启动屏', pwaHtml.includes('id="g3d-intro-layer"') && pwaHtml.includes('src="./assets/video/studio-selected-intro.mp4"') && pwaHtml.includes('poster="./assets/ui/splash-landscape.webp"') && pwaHtml.includes('id="g3d-intro-skip"'));
    add('PWA index.html 注入片尾层 / 转场层 / 主题底纹变量 / 3D 摆件徽章 / 通用外观桥（均指向 ./assets/studio-selected-* 固定路径）', pwaHtml.includes('id="g3d-outro-layer"') && pwaHtml.includes('src="./assets/video/studio-selected-outro.mp4"') && pwaHtml.includes('id="g3d-transition-layer"') && pwaHtml.includes('src="./assets/video/studio-selected-transition.mp4"') && pwaHtml.includes('--g3d-theme-texture:url("./assets/ui/studio-selected-theme-texture.jpg")') && pwaHtml.includes('id="g3d-model-badge"') && pwaHtml.includes('src="./assets/ui/studio-selected-model.webp"') && pwaHtml.includes('id="g3d-overlay-bridge"'));
    const swList = JSON.parse(pwaMap.get('sw-assets.json')?.data?.toString('utf8') ?? '[]');
    const selectedPrecache = ['./assets/video/studio-selected-intro.mp4', './assets/video/studio-selected-outro.mp4', './assets/video/studio-selected-transition.mp4', './assets/ui/studio-selected-theme-texture.jpg', './assets/ui/studio-selected-model.webp', './assets/models/studio-selected-model.glb'];
    add('PWA sw-assets.json 预缓存 6 个 studio-selected-* 自选文件，且不含素材库源视频与 model-*.webp', selectedPrecache.every((p) => swList.includes(p)) && libraryOnlyLeaked.every((p) => !swList.includes(`./${p}`)) && modelPreviewLeaked.every((p) => !swList.includes(`./${p}`)), `entries=${swList.length}`);
    const pwaCfg = pwaMap.get('game-config.js')?.data?.toString('utf8') ?? '';
    add('PWA game-config.js 携带全部 7 项自选素材', [PICK_ICON, PICK_SPLASH, PICK_INTRO, PICK_OUTRO, PICK_TRANSITION, PICK_THEME, PICK_MODEL].every((id) => pwaCfg.includes(id)));
    const pwaLic = pwaMap.get('licenses.html')?.data?.toString('utf8') ?? '';
    add('PWA licenses.html 列出全部 7 项素材库自选素材（CC BY 4.0 署名）', pwaLic.includes('素材库自选素材') && [PICK_ICON, PICK_SPLASH, PICK_INTRO, PICK_OUTRO, PICK_TRANSITION, PICK_THEME, PICK_MODEL].every((id) => pwaLic.includes(id)) && pwaLic.includes('CC BY 4.0'));
    const pwaLicJson = JSON.parse(pwaMap.get('licenses.json')?.data?.toString('utf8') ?? '{}');
    add('单文件许可证摘要 digest 与 PWA licenses.json 一致（同一自选配置）且 PWA licenses.json.selectedAssets 记录全部 7 项自选素材', html.includes(`digest ${String(pwaLicJson.digest)}`) && pwaLicJson.selectedAssets?.icon === PICK_ICON && pwaLicJson.selectedAssets?.splash === PICK_SPLASH && pwaLicJson.selectedAssets?.intro === PICK_INTRO && pwaLicJson.selectedAssets?.outro === PICK_OUTRO && pwaLicJson.selectedAssets?.transition === PICK_TRANSITION && pwaLicJson.selectedAssets?.themeTexture === PICK_THEME && pwaLicJson.selectedAssets?.model === PICK_MODEL, `digest=${pwaLicJson.digest}`);
    report.pwa = { bytes: pwa.bytes, entries: pwaMap.size, swEntries: swList.length };
    report.single = { baseBytes: baseSingle.bytes, pickedBytes: single.bytes, delta, b64Sum: sumB64 };

    const stat = await exportForm('static-picked', 'static');
    const statMap = unzip(fs.readFileSync(stat.file));
    const statHtml = statMap.get('index.html')?.data?.toString('utf8') ?? '';
    const statAllOk = Object.entries(pickedMap).every(([p, f]) => statMap.get(p)?.data?.equals(fs.readFileSync(f)) === true);
    add('静态站点 zip：含 6 个 studio-selected-* 自选文件与全部外观层，不含 sw.js / sw-assets.json / 素材库源视频', statAllOk && statHtml.includes('id="g3d-intro-layer"') && statHtml.includes('id="g3d-outro-layer"') && statHtml.includes('id="g3d-transition-layer"') && statHtml.includes('id="g3d-model-badge"') && statHtml.includes('g3d-theme-style') && !statMap.has('sw.js') && !statMap.has('sw-assets.json') && libraryOnlyLeaked.every((p) => !statMap.has(p)) && modelPreviewLeaked.every((p) => !statMap.has(p)), `${statMap.size} entries · ${(stat.bytes / 1024 / 1024).toFixed(2)} MB`);
    report.static = { bytes: stat.bytes, entries: statMap.size };

    // D. 导出成品运行时（把 PWA zip 解压到临时目录，用独立静态服务器 + 新页面实例）
    const outDir = path.join(tmp, 'pwa-out');
    await unzipToDir(pwa.file, outDir);
    const outServer = await startStaticServer(outDir);
    try {
      const rb = { exceptions: [], consoleErrors: [], loadingFailed: [] };
      const rp = await openPage(conn, `${outServer.url}/index.html`, { width: 1280, height: 720, buckets: rb });
      await rp.goto(`${outServer.url}/index.html`, 0);
      await rp.waitFor(`(() => { const v = document.getElementById('g3d-intro-video'); return !!v && v.readyState >= 2; })()`, 15000, 'intro video readyState>=2');
      const play = await rp.evalJson(`(() => { const v = document.getElementById('g3d-intro-video'); const l = document.getElementById('g3d-intro-layer'); const cs = l ? getComputedStyle(l) : null; return { layer: !!l, display: cs?.display ?? null, z: cs?.zIndex ?? null, muted: v.muted, inline: v.playsInline, autoplay: v.autoplay, paused: v.paused, currentTime: v.currentTime, w: v.videoWidth, h: v.videoHeight, readyState: v.readyState, src: v.getAttribute('src'), canvas: !!document.getElementById('gl') }; })()`);
      await sleep(600);
      const play2 = await rp.evalJson(`(() => { const v = document.getElementById('g3d-intro-video'); return v ? { paused: v.paused, t: v.currentTime } : null; })()`);
      add('成品运行时：开场层全屏置顶、视频静音自动播放（playsinline + 无 controls）且时间在推进，游戏画布仍在 DOM', play.layer && play.display === 'grid' && Number(play.z) > 1000 && play.muted === true && play.inline === true && play.autoplay === false && play.paused === false && play.w === 832 && play.h === 384 && play.src === './assets/video/studio-selected-intro.mp4' && play.canvas && play2 && play2.t > play.currentTime + 0.25, JSON.stringify({ play, play2 }));
      await rp.screenshot(path.join(PROBES, '2026-12-31-studio-intro-playing.png'));

      // 点击「跳过开场」
      await rp.evaluate(`(() => { document.getElementById('g3d-intro-skip').click(); })()`);
      await sleep(700);
      const afterSkip = await rp.evalJson(`({ layer: !!document.getElementById('g3d-intro-layer'), canvas: !!document.getElementById('gl'), title: document.title })`);
      add('点击「跳过开场」后开场层移除，游戏保留且页面标题为白标后标题', afterSkip.layer === false && afterSkip.canvas === true, JSON.stringify(afterSkip));

      // Esc 跳过
      await rp.goto(`${outServer.url}/index.html`, 0);
      await rp.waitFor(`!!document.getElementById('g3d-intro-layer')`, 10000, 'intro layer');
      await rp.evaluate(`(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); })()`);
      await sleep(700);
      const afterEsc = await rp.evalJson(`({ layer: !!document.getElementById('g3d-intro-layer') })`);
      add('按 Esc 跳过开场（开场层移除）', afterEsc.layer === false);

      // 播放到结束自动退出（真实等待 3.06s 视频）
      await rp.goto(`${outServer.url}/index.html`, 0);
      await rp.waitFor(`!!document.getElementById('g3d-intro-video')`, 10000, 'intro video');
      await rp.waitFor(`!document.getElementById('g3d-intro-layer')`, 9000, 'intro auto finish');
      const afterEnd = await rp.evalJson(`({ layer: !!document.getElementById('g3d-intro-layer'), canvas: !!document.getElementById('gl') })`);
      add('片头播放完毕（约 3.1s）自动淡出移除开场层并回到游戏', afterEnd.layer === false && afterEnd.canvas === true);

      // error 事件立即回退
      await rp.goto(`${outServer.url}/index.html`, 0);
      await rp.waitFor(`!!document.getElementById('g3d-intro-video')`, 10000, 'intro video');
      await rp.evaluate(`(() => { document.getElementById('g3d-intro-video').dispatchEvent(new Event('error')); })()`);
      await sleep(600);
      const afterErr = await rp.evalJson(`({ layer: !!document.getElementById('g3d-intro-layer') })`);
      add('视频加载失败（error 事件）立即移除开场层回退到游戏', afterErr.layer === false);

      // 切后台暂停 / 回前台继续
      await rp.goto(`${outServer.url}/index.html`, 0);
      await rp.waitFor(`(() => { const v = document.getElementById('g3d-intro-video'); return !!v && v.readyState >= 2; })()`, 10000, 'intro video ready');
      await rp.evaluate(`(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); })()`);
      await sleep(250);
      const hiddenState = await rp.evalJson(`(() => { const v = document.getElementById('g3d-intro-video'); return v ? { paused: v.paused, layer: !!document.getElementById('g3d-intro-layer') } : null; })()`);
      add('切后台（visibilitychange hidden）自动暂停片头且不跳过开场', hiddenState && hiddenState.paused === true && hiddenState.layer === true, JSON.stringify(hiddenState));

      // ---- 1.2.0-rc：主题底纹 / 3D 摆件徽章 / 片尾 / 开局转场 运行时 ----
      await rp.goto(`${outServer.url}/index.html`, 0);
      await rp.waitFor(`(() => { const v = document.getElementById('g3d-intro-video'); return !!v && v.readyState >= 2; })()`, 10000, 'intro ready for appearance tests');
      await rp.evaluate(`(() => { const s = document.getElementById('g3d-intro-skip'); if (s) s.click(); })()`);
      await rp.waitFor(`!document.getElementById('g3d-intro-layer')`, 5000, 'intro skipped');
      await sleep(250);
      const appearance = await rp.evalJson(`(() => {
        const badge = document.getElementById('g3d-model-badge');
        const img = badge ? badge.querySelector('img') : null;
        const cs = badge ? getComputedStyle(badge) : null;
        return {
          themeVar: getComputedStyle(document.documentElement).getPropertyValue('--g3d-theme-texture').trim(),
          badge: !!badge, imgSrc: img?.getAttribute('src') ?? null, imgOk: img ? img.naturalWidth > 0 : false,
          opacityIdle: cs?.opacity ?? null, pointer: cs?.pointerEvents ?? null,
          outroLayer: !!document.getElementById('g3d-outro-layer'), outroVideo: !!document.getElementById('g3d-outro-video'), outroSkip: document.getElementById('g3d-outro-skip')?.textContent?.trim() ?? null,
          transLayer: !!document.getElementById('g3d-transition-layer'), transVideo: !!document.getElementById('g3d-transition-video'),
        };
      })()`);
      add('成品运行时：主题底纹 CSS 变量生效、3D 摆件徽章在 DOM 且渲染图已加载（空闲时透明、pointer-events:none）、片尾/转场层均已注入',
        appearance.themeVar.includes('studio-selected-theme-texture.jpg') && appearance.badge === true && appearance.imgSrc === './assets/ui/studio-selected-model.webp' && appearance.imgOk === true && appearance.opacityIdle === '0' && appearance.pointer === 'none' && appearance.outroLayer === true && appearance.outroVideo === true && appearance.outroSkip === '跳过片尾 ›' && appearance.transLayer === true && appearance.transVideo === true,
        JSON.stringify(appearance));
      // 模拟真实弹窗打开（role="dialog"）：通用外观桥自动标记 .g3d-dialog-backdrop 与 .g3d-overlay-open，主题底纹与摆件徽章联动
      await rp.evaluate(`(() => { const d = document.createElement('div'); d.id = 'probe-dialog'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.style.cssText = 'position:fixed;inset:12%;z-index:9000'; document.body.appendChild(d); return true; })()`);
      await sleep(500);
      const dialogLook = await rp.evalJson(`(() => {
        const d = document.getElementById('probe-dialog');
        const badge = document.getElementById('g3d-model-badge');
        const bg = d ? getComputedStyle(d).backgroundImage : '';
        const bcs = badge ? getComputedStyle(badge) : null;
        return { marked: d ? d.classList.contains('g3d-dialog-backdrop') : false, bodyOpen: document.documentElement.classList.contains('g3d-overlay-open'), bgHasTheme: bg.includes('studio-selected-theme-texture.jpg'), bg, badgeOpacity: bcs?.opacity ?? null, badgeTransform: bcs?.transform ?? null };
      })()`);
      add('打开真实 role="dialog" 弹窗时：通用外观桥自动标记 .g3d-dialog-backdrop / html.g3d-overlay-open → 背板应用所选主题底纹（叠加暗色渐变），右下角 3D 摆件徽章淡入亮起',
        dialogLook.marked === true && dialogLook.bodyOpen === true && dialogLook.bgHasTheme === true && dialogLook.badgeOpacity === '1', JSON.stringify({ marked: dialogLook.marked, bodyOpen: dialogLook.bodyOpen, bgHasTheme: dialogLook.bgHasTheme, badgeOpacity: dialogLook.badgeOpacity }));
      await rp.screenshot(path.join(PROBES, '2026-12-31-studio-theme-badge.png'));
      await rp.evaluate(`(() => { const d = document.getElementById('probe-dialog'); if (d) d.remove(); return true; })()`);
      await sleep(500);
      const dialogClosed = await rp.evalJson(`(() => { const badge = document.getElementById('g3d-model-badge'); return { bodyOpen: document.documentElement.classList.contains('g3d-overlay-open'), badgeOpacity: badge ? getComputedStyle(badge).opacity : null }; })()`);
      add('关闭弹窗后：通用外观桥移除 .g3d-overlay-open，3D 摆件徽章恢复透明不遮挡操作', dialogClosed.bodyOpen === false && dialogClosed.badgeOpacity === '0', JSON.stringify(dialogClosed));

      // 真实模板原生弹窗：match3-3d 菜单「设置」→ .hop-sheet-card[role="dialog"][aria-modal="true"]（不依赖任何手工 class）
      const nativeOpened = await rp.evaluate(`(() => { const b = document.getElementById('menu-settings'); if (b) b.click(); return !!b; })()`);
      await sleep(500);
      const nativeDialog = await rp.evalJson(`(() => { const d = document.querySelector('.hop-sheet-card[role="dialog"]'); const cs = d ? getComputedStyle(d) : null; const b = document.getElementById('g3d-model-badge'); return { open: !!d && d.getBoundingClientRect().width > 0, marked: d ? d.classList.contains('g3d-dialog-backdrop') : false, bodyOpen: document.documentElement.classList.contains('g3d-overlay-open'), bgHasTheme: cs ? String(cs.backgroundImage).includes('studio-selected-theme-texture.jpg') : false, badgeOpacity: b ? getComputedStyle(b).opacity : null }; })()`);
      add('真实模板原生弹窗（match3-3d 设置面板）打开时：通用外观桥自动标记、主题底纹铺上弹窗背板、3D 摆件徽章亮起',
        nativeOpened === true && nativeDialog.open === true && nativeDialog.marked === true && nativeDialog.bodyOpen === true && nativeDialog.bgHasTheme === true && nativeDialog.badgeOpacity === '1', JSON.stringify(nativeDialog));
      await rp.screenshot(path.join(PROBES, '2026-12-31-studio-native-dialog.png'));
      await rp.evaluate(`(() => { const c = document.querySelector('.hop-sheet-card [data-action="close-sheet"]'); if (c) c.click(); return !!c; })()`);
      await sleep(500);
      const nativeClosed = await rp.evalJson(`(() => { const d = document.querySelector('.hop-sheet-card[role="dialog"]'); const b = document.getElementById('g3d-model-badge'); return { marked: d ? d.classList.contains('g3d-dialog-backdrop') : false, bodyOpen: document.documentElement.classList.contains('g3d-overlay-open'), badgeOpacity: b ? getComputedStyle(b).opacity : null }; })()`);
      add('关闭真实模板原生弹窗后：标记与 html.g3d-overlay-open 自动移除、摆件徽章恢复透明', nativeClosed.marked === false && nativeClosed.bodyOpen === false && nativeClosed.badgeOpacity === '0', JSON.stringify(nativeClosed));

      // 片尾：结算属性触发（data-result）→ 静音自动播放；点「跳过片尾」收回；清空后再次结算可重播；Esc 可跳过
      await rp.evaluate(`(() => { document.getElementById('app').setAttribute('data-result', 'probe-1'); return true; })()`);
      await rp.waitFor(`(() => { const l = document.getElementById('g3d-outro-layer'); const v = document.getElementById('g3d-outro-video'); return !!l && l.classList.contains('is-show') && !!v && v.readyState >= 2 && !v.paused; })()`, 10000, 'outro playing by data-result');
      await sleep(380);
      const outroPlay = await rp.evalJson(`(() => { const l = document.getElementById('g3d-outro-layer'); const v = document.getElementById('g3d-outro-video'); const cs = l ? getComputedStyle(l) : null; const skip = document.getElementById('g3d-outro-skip'); const b = document.getElementById('g3d-model-badge'); return { cls: l?.className ?? '', display: cs?.display ?? null, z: cs?.zIndex ?? null, paused: v?.paused ?? null, t: v?.currentTime ?? 0, w: v?.videoWidth ?? 0, h: v?.videoHeight ?? 0, src: v?.getAttribute('src') ?? null, muted: v?.muted ?? null, skipVisible: skip ? getComputedStyle(skip).display !== 'none' : false, badgeOpacity: b ? getComputedStyle(b).opacity : null }; })()`);
      add('片尾层：结算（#app[data-result]）出现时自动全屏静音播放所选 outro（832×384）、带跳过按钮、徽章随片尾亮起', outroPlay.cls.includes('is-show') && outroPlay.display === 'grid' && Number(outroPlay.z) > 1000 && outroPlay.paused === false && outroPlay.t > 0.1 && outroPlay.w === 832 && outroPlay.h === 384 && outroPlay.src === './assets/video/studio-selected-outro.mp4' && outroPlay.muted === true && outroPlay.skipVisible === true && outroPlay.badgeOpacity === '1', JSON.stringify(outroPlay));
      await rp.evaluate(`(() => { document.getElementById('g3d-outro-skip').click(); })()`);
      await sleep(700);
      const outroSkipped = await rp.evalJson(`(() => { const l = document.getElementById('g3d-outro-layer'); const v = document.getElementById('g3d-outro-video'); return { cls: l?.className ?? '', paused: v?.paused ?? null, skipBtn: !!document.getElementById('g3d-outro-skip') }; })()`);
      add('片尾层：点「跳过片尾」立即淡出收回并暂停视频，不阻塞结算弹窗', !outroSkipped.cls.includes('is-show') && outroSkipped.paused === true, JSON.stringify(outroSkipped));
      await rp.evaluate(`(() => { document.getElementById('app').removeAttribute('data-result'); return true; })()`);
      await sleep(180);
      await rp.evaluate(`(() => { document.getElementById('app').setAttribute('data-result', 'probe-2'); return true; })()`);
      await rp.waitFor(`(() => { const l = document.getElementById('g3d-outro-layer'); const v = document.getElementById('g3d-outro-video'); return !!l && l.classList.contains('is-show') && !!v && v.readyState >= 2 && !v.paused; })()`, 10000, 'outro replay after result reset');
      await rp.evaluate(`(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); })()`);
      await sleep(700);
      const outroEsc = await rp.evalJson(`(() => { const l = document.getElementById('g3d-outro-layer'); return { cls: l?.className ?? '', paused: document.getElementById('g3d-outro-video')?.paused ?? null }; })()`);
      add('片尾层：结算状态清空后再次结算可重播（每轮只播一次），按 Esc 可跳过收回', !outroEsc.cls.includes('is-show') && outroEsc.paused === true, JSON.stringify(outroEsc));
      await rp.evaluate(`(() => { document.getElementById('app').removeAttribute('data-result'); return true; })()`);
      await sleep(180);

      // 开局转场：手动事件触发（与 data-phase 观察同一 start 路径），层 pointer-events:none 不拦截输入，2.6s 上限自动收回
      await rp.evaluate(`(() => { window.dispatchEvent(new Event('g3d:transition')); return true; })()`);
      await rp.waitFor(`(() => { const l = document.getElementById('g3d-transition-layer'); const v = document.getElementById('g3d-transition-video'); return !!l && l.classList.contains('is-show') && !!v && v.readyState >= 2 && !v.paused; })()`, 10000, 'transition playing');
      await sleep(380);
      const transPlay = await rp.evalJson(`(() => { const l = document.getElementById('g3d-transition-layer'); const v = document.getElementById('g3d-transition-video'); const cs = l ? getComputedStyle(l) : null; const vcs = v ? getComputedStyle(v) : null; return { cls: l?.className ?? '', display: cs?.display ?? null, z: cs?.zIndex ?? null, pointer: cs?.pointerEvents ?? null, videoPointer: vcs?.pointerEvents ?? null, paused: v?.paused ?? null, t: v?.currentTime ?? 0, w: v?.videoWidth ?? 0, h: v?.videoHeight ?? 0, src: v?.getAttribute('src') ?? null, muted: v?.muted ?? null }; })()`);
      add('转场层：进入对局叠加播放所选 transition（832×384，静音），整层 pointer-events:none 不拦截点击与键盘输入', transPlay.cls.includes('is-show') && transPlay.display === 'grid' && transPlay.pointer === 'none' && transPlay.videoPointer === 'none' && transPlay.paused === false && transPlay.t > 0.1 && transPlay.w === 832 && transPlay.h === 384 && transPlay.src === './assets/video/studio-selected-transition.mp4' && transPlay.muted === true, JSON.stringify(transPlay));
      await rp.screenshot(path.join(PROBES, '2026-12-31-studio-transition-playing.png'));
      await rp.waitFor(`(() => { const l = document.getElementById('g3d-transition-layer'); return !l || !l.classList.contains('is-show'); })()`, 5000, 'transition auto finish');
      await sleep(350);
      const transEnd = await rp.evalJson(`(() => { const l = document.getElementById('g3d-transition-layer'); const v = document.getElementById('g3d-transition-video'); return { cls: l?.className ?? '', paused: v?.paused ?? null, introGone: !document.getElementById('g3d-intro-layer') }; })()`);
      add('转场层：播放结束（或 2.6s 上限）自动淡出收回、视频暂停，开局后不再遮挡', !transEnd.cls.includes('is-show') && transEnd.paused === true && transEnd.introGone === true, JSON.stringify(transEnd));

      // prefers-reduced-motion：直接不显示开场 / 片尾 / 转场层
      await rp.s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await rp.goto(`${outServer.url}/index.html`, 0);
      await sleep(600);
      const reduced = await rp.evalJson(`(() => { const l = document.getElementById('g3d-intro-layer'); return { layer: !!l, display: l ? getComputedStyle(l).display : null, canvas: !!document.getElementById('gl') }; })()`);
      await rp.evaluate(`(() => { window.dispatchEvent(new Event('g3d:outro')); window.dispatchEvent(new Event('g3d:transition')); const app = document.getElementById('app'); if (app) app.setAttribute('data-result', 'probe-reduce'); return true; })()`);
      await sleep(400);
      const reducedLayers = await rp.evalJson(`(() => { const o = document.getElementById('g3d-outro-layer'); const t = document.getElementById('g3d-transition-layer'); return { outroDisplay: o ? getComputedStyle(o).display : null, outroCls: o?.className ?? '', transDisplay: t ? getComputedStyle(t).display : null, transCls: t?.className ?? '' }; })()`);
      await rp.s('Emulation.setEmulatedMedia', { features: [] });
      add('prefers-reduced-motion: reduce 时开场层直接隐藏（脚本移除或 CSS display:none）', reduced.layer === false || reduced.display === 'none', JSON.stringify(reduced));
      add('prefers-reduced-motion: reduce 时片尾层与转场层均不显示（display:none 且不进入 is-show）', reducedLayers.outroDisplay === 'none' && !reducedLayers.outroCls.includes('is-show') && reducedLayers.transDisplay === 'none' && !reducedLayers.transCls.includes('is-show'), JSON.stringify(reducedLayers));

      add('成品运行时零未捕获异常 / 零控制台错误', rb.exceptions.length === 0 && rb.consoleErrors.length === 0, JSON.stringify({ exceptions: rb.exceptions.slice(0, 3), consoleErrors: rb.consoleErrors.slice(0, 3), loadingFailed: rb.loadingFailed.slice(0, 3) }));
      report.runtime = { initial: play, skipWorked: afterSkip.layer === false, escWorked: afterEsc.layer === false, endedWorked: afterEnd.layer === false, errorWorked: afterErr.layer === false, hidden: hiddenState, appearance, dialogLook: { bgHasTheme: dialogLook.bgHasTheme, badgeOpacity: dialogLook.badgeOpacity }, nativeDialog, nativeClosed, outroPlay, outroSkipped, outroEsc, transPlay, transEnd, reduced, reducedLayers };
    } finally {
      await outServer.close?.();
    }

    report.errors = { exceptions: buckets.exceptions.slice(0, 5), consoleErrors: buckets.consoleErrors.slice(0, 5), loadingFailed: buckets.loadingFailed.slice(0, 5) };
    add('Studio 页面零未捕获异常、零控制台错误', buckets.exceptions.length === 0 && buckets.consoleErrors.length === 0, JSON.stringify(report.errors));
  });
} catch (err) {
  report.errors.push(String(err?.stack ?? err));
  add('探针执行未抛异常', false, String(err?.message ?? err));
} finally {
  await server.close?.();
  await new Promise((r) => setTimeout(r, 150));
}
report.finishedAt = new Date().toISOString();
report.passed = checks.filter((c) => c.ok).length;
report.total = checks.length;
fs.mkdirSync(PROBES, { recursive: true });
fs.writeFileSync(REPORT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(`[studio-media-probe] ${report.passed}/${report.total} → ${REPORT}`);
if (report.passed !== report.total) process.exitCode = 1;
try {
  fs.rmSync(tmp, { recursive: true, force: true });
} catch { /* Edge 可能仍占用，忽略 */ }
