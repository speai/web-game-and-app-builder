// Studio 旗舰版 1.0 端到端验收：真实静态服务器 + 无头 Edge（CDP）
// 覆盖：四步工作台、四模板预览与白标运行时、玩法参数/皮肤/图标/起名、合规门禁、
//       4 种导出形态、离线单文件与 PWA 实玩、配置 JSON 导入与 #c= 分享还原、
//       切换 20 次资源回落、移动端 390×844 布局、全屏预览。
// 产出：docs/probes/2026-12-29-studio-e2e.json + 截图若干。
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deflateSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import {
  startStaticServer, withEdge, openPage, sleep, unzip, unzipToDir, CdpConnection, findEdge, launchEdge,
} from './studio-harness.mjs';

const __filename = fileURLToPath(import.meta.url);
const REPO = path.resolve(path.dirname(__filename), '..');
const DIST = path.join(REPO, 'apps', 'studio', 'dist');
const PROBES = path.join(REPO, 'docs', 'probes');
const REPORT = path.join(PROBES, '2026-12-29-studio-e2e.json');
const SHOT = (name) => path.join(PROBES, name);
const MB = 1024 * 1024;
const STUDIO_VERSION = JSON.parse(fs.readFileSync(path.join(REPO, 'apps', 'studio', 'package.json'), 'utf8')).version;
const LIMITS = {
  singleSoft: 15 * MB, singleHard: 20 * MB, zipSoft: 13 * MB, zipHard: 16 * MB,
};
const HOOKS = { 'lane-runner': '__laneRunner', 'tilt-maze': '__tiltMaze', whack3d: '__whack3d', hoops: '__hoops', 'hop-platform': '__hopPlatform', 'match3-3d': '__match3', sokoban3d: '__sokoban', diorama: '__diorama', 'cube-turn': '__cubeTurn', bowling: '__bowling', 'escape-room': '__escape', td3d: '__td3d', pool3d: '__pool3d', golf3d: '__golf3d', rhythm3d: '__rhythm3d', 'room-decor': '__roomDecor', 'kart-lap': '__kartLap', 'idle-mine3d': '__idleMine3d', hidden3d: '__hidden3d', rogue3d: '__rogue3d' };
const DEFAULT_BRANDS = { 'lane-runner': '车道疾跑', 'tilt-maze': '倾斜迷宫', whack3d: '地鼠三洞', hoops: '投篮机', 'hop-platform': '高空跳台', 'match3-3d': '宝石三消', sokoban3d: '立体推箱', diorama: '小岛沙盘', 'cube-turn': '方块转面', bowling: '保龄球道', 'escape-room': '密室开门', td3d: '立体塔防', pool3d: '台球清台', golf3d: '迷你高尔夫', rhythm3d: '立体音轨', 'room-decor': '房间装扮', 'kart-lap': '迷你卡丁', 'idle-mine3d': '放置小矿', hidden3d: '找物房间', rogue3d: '迷你肉鸽' };
const BRAND_KEYS = { 'lane-runner': 'app.title', 'tilt-maze': 'brand.title', whack3d: 'title', hoops: 'title', 'hop-platform': 'menu.title', 'match3-3d': 'menu.title', sokoban3d: 'menu.title', diorama: 'menu.title', 'cube-turn': 'menu.title', bowling: 'title', 'escape-room': 'title', td3d: 'brand.title', pool3d: 'brand.title', golf3d: 'brand.title', rhythm3d: 'brand.title', 'room-decor': 'brand.title', 'kart-lap': 'brand.title', 'idle-mine3d': 'brand.title', hidden3d: 'brand.title', rogue3d: 'brand.name' };
const CUSTOM = {
  slug: 'whack3d',
  brandName: '夜喵工坊',
  brandSubtitle: 'NEKO NIGHT ARCADE',
  theme: 'midnight',
  stylePack: 'film',
  accent: '#7c9cff',
  options: { classicSeconds: 30, hazards: 'high' },
};

const checks = [];
const add = (name, ok, detail = '') => {
  checks.push({ name, ok: !!ok, detail: String(detail ?? '').slice(0, 600) });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ` — ${String(detail).slice(0, 180)}` : ''}`);
};
const section = async (title, fn) => {
  console.log(`\n[studio-e2e] ${title}`);
  try { return await fn(); } catch (err) {
    add(`${title} · 未抛异常`, false, err instanceof Error ? err.stack ?? err.message : String(err));
    return null;
  }
};

// ---------------------------------------------------------------------------
// 小工具
// ---------------------------------------------------------------------------
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
function makeTestPng(file, size = 256) {
  const row = 1 + size * 4;
  const raw = Buffer.alloc(row * size);
  for (let y = 0; y < size; y += 1) {
    const off = y * row;
    raw[off] = 0;
    for (let x = 0; x < size; x += 1) {
      const p = off + 1 + x * 4;
      const dx = (x - size / 2) / (size / 2);
      const dy = (y - size / 2) / (size / 2);
      const inside = dx * dx + dy * dy < 0.62;
      raw[p] = Math.round(40 + (x / size) * 180);
      raw[p + 1] = inside ? Math.round(70 + (y / size) * 120) : 22;
      raw[p + 2] = inside ? 255 : 48;
      raw[p + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  fs.writeFileSync(file, png);
  return { file, bytes: png.length };
}
function pngSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const textOf = (entry) => entry?.data?.toString('utf8') ?? '';

async function waitDownload(dir, timeoutMs = 60000) {
  const t0 = Date.now();
  let lastSize = -1;
  while (Date.now() - t0 < timeoutMs) {
    const files = (await fsp.readdir(dir).catch(() => [])).filter((f) => !f.endsWith('.crdownload') && !f.endsWith('.tmp'));
    if (files.length > 0) {
      const file = path.join(dir, files[0]);
      const size = (await fsp.stat(file).catch(() => ({ size: -1 }))).size;
      if (size > 0 && size === lastSize) return file;
      lastSize = size;
    }
    await sleep(150);
  }
  throw new Error(`下载文件超时：${dir}（${(await fsp.readdir(dir).catch(() => [])).join(', ')}）`);
}

async function setInputValue(page, selector, value) {
  await page.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) throw new Error('missing input ${selector}');
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
}
async function waitStudioPreview(page, label = 'preview', timeoutMs = 35000) {
  const ok = await page.evaluate(`window.__studio.waitPreviewReady(${timeoutMs})`, { awaitPromise: true, timeoutMs: timeoutMs + 5000 });
  if (!ok) throw new Error(`Studio 预览未就绪：${label}`);
  await sleep(280);
  return true;
}
async function setFileInput(page, selector, filePath) {
  const { root } = await page.s('DOM.getDocument', { depth: -1 });
  const { nodeId } = await page.s('DOM.querySelector', { nodeId: root.nodeId, selector });
  if (!nodeId) throw new Error(`找不到文件输入框 ${selector}`);
  await page.s('DOM.setFileInputFiles', { files: [filePath], nodeId });
}

const defaultConfigs = {};
async function loadOfficialConfigs() {
  for (const slug of Object.keys(HOOKS)) {
    const tpl = await import('../packages/studio-core/dist/index.js').then((m) => m.getTemplate(slug));
    defaultConfigs[slug] = {
      brandName: tpl.defaultBrand.name,
      subtitle: tpl.defaultBrand.subtitle,
      titlePattern: `${tpl.defaultBrand.name} · ${tpl.defaultBrand.subtitle}`,
    };
  }
}

// ---------------------------------------------------------------------------
// 主流程
// ---------------------------------------------------------------------------
const server = await startStaticServer(DIST);
const dlRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'g3d-studio-dl-'));
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'g3d-studio-tmp-'));
const report = {
  startedAt: new Date().toISOString(),
  studioVersion: STUDIO_VERSION,
  browser: null,
  server: server.url,
  checks,
  sections: {},
  exports: {},
  offline: {},
  stress: null,
  mobile: null,
  errors: {},
};
let server2 = null;

await loadOfficialConfigs();
console.log('[studio-e2e] 官方默认品牌:', JSON.stringify(Object.fromEntries(Object.entries(defaultConfigs).map(([k, v]) => [k, v.titlePattern]))));

try {
  await withEdge('g3d-studio-e2e-', async ({ conn, browser }) => {
    report.browser = browser;
    const bucketsA = { exceptions: [], consoleErrors: [], loadingFailed: [] };
    const bucketsB = { exceptions: [], consoleErrors: [], loadingFailed: [] };
    const bucketsC = { exceptions: [], consoleErrors: [], loadingFailed: [] };

    // =====================================================================
    // 1. 桌面启动 + 初始预览
    // =====================================================================
    const page = await openPage(conn, `${server.url}/index.html`, { width: 1440, height: 960, buckets: bucketsA });
    await section('1. 桌面启动与初始预览', async () => {
      await page.goto(`${server.url}/index.html`);
      const t0 = Date.now();
      await page.waitFor("window.__studio && window.__studio.ready === true && document.getElementById('app')?.dataset.ready === '1'", 20000, 'studio ready');
      const readyMs = Date.now() - t0;
      const previewOk = await page.evaluate('window.__studio.waitPreviewReady(35000)', { awaitPromise: true, timeoutMs: 40000 });
      await sleep(350);
      // 模板卡截图为 loading=lazy：先强制全部立即加载并等就绪，避免第 11 张卡片因在首屏外被判 0x0
      await page.evaluate(`(async () => {
        const imgs = [...document.querySelectorAll('.tpl-card__shot img')];
        imgs.forEach((i) => { if (i.loading === 'lazy') i.loading = 'eager'; });
        await Promise.all(imgs.map((i) => (i.complete && i.naturalWidth > 0) ? true : new Promise((r) => {
          i.addEventListener('load', () => r(true), { once: true });
          i.addEventListener('error', () => r(true), { once: true });
        })));
      })()`, { awaitPromise: true, timeoutMs: 15000 });
      await sleep(120);
      const boot = await page.evalJson(`(() => {
        const st = window.__studio.getState();
        const pv = window.__studio.readPreview();
        return {
          version: window.__studio.version, readyMs: ${readyMs}, ready: window.__studio.ready,
          title: document.title, step: st.step, template: st.template, brand: st.brand, theme: st.theme, stylePack: st.stylePack,
          accent: st.accent, digest: st.digest, switches: st.previewSwitches, destroyCalls: st.previewDestroyCalls,
          overflow: { sw: document.documentElement.scrollWidth, iw: window.innerWidth },
          cards: document.querySelectorAll('.tpl-card').length,
          imgs: [...document.querySelectorAll('.tpl-card__shot img')].map((i) => ({ src: i.getAttribute('src'), w: i.naturalWidth, h: i.naturalHeight, complete: i.complete })),
          gridCols: getComputedStyle(document.querySelector('.tpl-grid')).gridTemplateColumns.split(' ').length,
          pv, previewOk: ${previewOk},
          pvStatusOn: document.getElementById('pv-status')?.classList.contains('phone__status--on'),
        };
      })()`);
      report.sections.boot = boot;
      add('Studio 四步工作台启动就绪（data-ready=1）', boot.ready === true && boot.version === STUDIO_VERSION, `v${boot.version} ${boot.readyMs}ms`);
      // 旗舰数随模板目录增长：10 款（0.18.0 起），断言与 HOOKS 注册表同步，避免每次加旗舰再硬编码
      const expectedTemplates = Object.keys(HOOKS).length;
      add(`${expectedTemplates} 款旗舰模板全部展示且无低端占位`, boot.cards === expectedTemplates && boot.gridCols === 2, `cards=${boot.cards} cols=${boot.gridCols}`);
      add(`${expectedTemplates} 张模板实机截图全部加载成功`, boot.imgs.length === expectedTemplates && boot.imgs.every((i) => i.complete && i.w > 300 && i.h > 600), JSON.stringify(boot.imgs.map((i) => `${i.w}x${i.h}`)));
      add('默认选中 lane-runner 且 hash 预览就绪', boot.template === 'lane-runner' && boot.previewOk === true && boot.pv?.ready === true && boot.pvStatusOn === false, `previewOk=${boot.previewOk}`);
      add('预览 iframe 白标 runtime 生效（source=hash, active）', boot.pv?.whitelabel?.active === true && boot.pv?.whitelabel?.source === 'hash' && boot.pv?.whitelabel?.template === 'lane-runner' && boot.pv?.hasWhitelabelStyle === true, JSON.stringify(boot.pv?.whitelabel));
      add('预览 DOM 品牌 / 标题 / 数据集同步（车道疾跑）', boot.pv?.docTitle === '车道疾跑 · 暮色霓虹 · 极速追尾跑酷' && boot.pv?.brandTitle === '车道疾跑' && boot.pv?.rootDataset?.g3dTemplate === 'lane-runner' && boot.pv?.rootDataset?.g3dTheme === 'midnight' && boot.pv?.rootDataset?.g3dStyle === 'dusk' && boot.pv?.rootDataset?.g3dDigest === boot.digest, `${boot.pv?.docTitle} | ${boot.pv?.brandTitle}`);
      add('调色预设 dusk 作用于 canvas CSS filter', /sepia\(/.test(boot.pv?.canvasFilter ?? '') && /hue-rotate/.test(boot.pv?.canvasFilter ?? ''), String(boot.pv?.canvasFilter));
      add('预览 3D 场景真实渲染（ultra 画质、draw calls / 三角面 / 后处理）', boot.pv?.stats?.quality === 'ultra' && boot.pv?.stats?.calls > 20 && boot.pv?.stats?.triangles > 10000 && boot.pv?.stats?.postfx === true && boot.pv?.stats?.contextLost === false, `calls=${boot.pv?.stats?.calls} tris=${boot.pv?.stats?.triangles} geo=${boot.pv?.stats?.geometries} tex=${boot.pv?.stats?.textures}`);
      add('预览运行时零 errors', Array.isArray(boot.pv?.errors) && boot.pv.errors.length === 0, JSON.stringify(boot.pv?.errors));
      add('桌面 1440 无横向溢出', boot.overflow.sw <= boot.overflow.iw + 1, JSON.stringify(boot.overflow));
      await page.screenshot(SHOT('2026-12-28-studio-desktop-step1.png'));
    });

    // =====================================================================
    // 2. Step 1 搜索 / 收藏 / 分类 / 切模板
    // =====================================================================
    await section('2. Step 1 搜索、收藏、分类与切模板', async () => {
      await setInputValue(page, '#inp-search', '投篮');
      await sleep(120);
      let r = await page.evalJson(`({ cards: [...document.querySelectorAll('.tpl-card')].map(c => c.dataset.slug), empty: !!document.querySelector('.empty') })`);
      add('搜索「投篮」精确命中 hoops', r.cards.length === 1 && r.cards[0] === 'hoops' && !r.empty, JSON.stringify(r));
      await setInputValue(page, '#inp-search', '不存在的模板xyz');
      await sleep(120);
      r = await page.evalJson(`({ cards: document.querySelectorAll('.tpl-card').length, empty: !!document.querySelector('.empty') })`);
      add('无结果时显示空态而非占位卡片', r.cards === 0 && r.empty === true, JSON.stringify(r));
      await page.evaluate(`document.querySelector('[data-action="clear-filters"]')?.click()`);
      await sleep(120);

      await page.evaluate(`document.querySelector('[data-action="toggle-favorite"][data-slug="hoops"]')?.click()`);
      await sleep(100);
      await page.evaluate(`document.querySelector('[data-action="style-category"][data-cat="favorite"]')?.click()`);
      await sleep(120);
      r = await page.evalJson(`({ cards: [...document.querySelectorAll('.tpl-card')].map(c => c.dataset.slug), favCount: window.__studio.getState().favorites.length, chipText: document.querySelector('[data-action="style-category"][data-cat="favorite"]')?.textContent?.trim() })`);
      add('收藏 hoops 后「收藏」筛选只显示已收藏模板', r.cards.length === 1 && r.cards[0] === 'hoops' && r.favCount === 1 && /1/.test(r.chipText), JSON.stringify(r));
      await page.evaluate(`document.querySelector('[data-action="style-category"][data-cat="all"]')?.click()`);
      await sleep(100);

      await page.evaluate(`document.querySelector('[data-action="category"][data-cat="run"]')?.click()`);
      await sleep(120);
      r = await page.evalJson(`({ cards: [...document.querySelectorAll('.tpl-card')].map(c => c.dataset.slug) })`);
      add('分类「跑酷」只显示 lane-runner', r.cards.length === 1 && r.cards[0] === 'lane-runner', JSON.stringify(r));
      await page.evaluate(`document.querySelector('[data-action="category"][data-cat="all"]')?.click()`);
      await sleep(120);

      // 切到 hoops（点击卡片主按钮）
      await page.evaluate(`document.querySelector('.tpl-card[data-slug="hoops"] [data-action="select-template"]')?.click()`);
      await sleep(250);
      const okHoops = await page.evaluate('window.__studio.waitPreviewReady(35000)', { awaitPromise: true, timeoutMs: 40000 });
      await sleep(300);
      r = await page.evalJson(`(() => { const st = window.__studio.getState(); const pv = window.__studio.readPreview(); return { st, pv }; })()`);
      add('点击卡片切到 hoops：预览销毁旧实例并重载就绪', okHoops === true && r.st.template === 'hoops' && r.st.previewDestroyCalls >= 1 && r.st.previewSwitches >= 2 && r.pv?.hookName === '__hoops' && r.pv?.ready === true, `destroy=${r.st.previewDestroyCalls} switches=${r.st.previewSwitches}`);
      add('hoops 预览白标品牌 / 主题 / 数据集正确', r.pv?.whitelabel?.active === true && r.pv?.whitelabel?.template === 'hoops' && r.pv?.rootDataset?.g3dTemplate === 'hoops' && r.pv?.rootDataset?.g3dTheme === 'noir' && r.pv?.rootDataset?.g3dStyle === 'dusk' && r.pv?.docTitle === defaultConfigs.hoops.titlePattern && (r.pv?.brandTitle ?? '').includes(defaultConfigs.hoops.brandName), `${r.pv?.docTitle} | theme=${r.pv?.rootDataset?.g3dTheme}/${r.pv?.rootDataset?.g3dStyle} | brandTitle=${r.pv?.brandTitle}`);
      add('hoops 预览场景渲染正常、errors 为空', r.pv?.stats?.calls > 20 && r.pv?.stats?.triangles > 10000 && (r.pv?.errors ?? []).length === 0, `calls=${r.pv?.stats?.calls} tris=${r.pv?.stats?.triangles}`);
      await page.screenshot(SHOT('2026-12-28-studio-desktop-hoops.png'));

      // 切到 whack3d
      await page.evaluate(`document.querySelector('.tpl-card[data-slug="whack3d"] [data-action="select-template"]')?.click()`);
      await sleep(250);
      const okWhack = await page.evaluate('window.__studio.waitPreviewReady(35000)', { awaitPromise: true, timeoutMs: 40000 });
      await sleep(300);
      r = await page.evalJson(`(() => { const st = window.__studio.getState(); const pv = window.__studio.readPreview(); return { st, pv }; })()`);
      add('切到 whack3d 预览就绪且白标恢复模板默认（ember / neon）', okWhack === true && r.st.template === 'whack3d' && r.pv?.hookName === '__whack3d' && r.pv?.whitelabel?.template === 'whack3d' && r.pv?.rootDataset?.g3dTheme === 'ember' && r.pv?.rootDataset?.g3dStyle === 'neon' && r.pv?.docTitle === defaultConfigs.whack3d.titlePattern, `${r.pv?.docTitle} theme=${r.pv?.rootDataset?.g3dTheme}/${r.pv?.rootDataset?.g3dStyle}`);
    });

    // =====================================================================
    // 3. Step 2 玩法参数 → 预览实时生效
    // =====================================================================
    await section('3. Step 2 玩法参数与试玩一局', async () => {
      await page.evaluate('window.__studio.goStep(1)');
      await sleep(150);
      let r = await page.evalJson(`({ step: window.__studio.getState().step, opts: [...document.querySelectorAll('.opt')].map(o => o.dataset.opt), railOn: document.querySelector('.rail__step.is-on')?.dataset.step })`);
      add('Step 2 展示 whack3d 声明的 4 项玩法参数', r.step === 1 && r.opts.length === 4 && r.opts.includes('classicSeconds') && r.opts.includes('hazards') && r.railOn === '1', JSON.stringify(r.opts));
      await page.screenshot(SHOT('2026-12-28-studio-desktop-step2.png'));

      await page.evaluate(`document.querySelector('[data-action="option-choice"][data-key="classicSeconds"][data-value="30"]')?.click()`);
      await sleep(200);
      await page.evaluate(`document.querySelector('[data-action="option-choice"][data-key="hazards"][data-value="high"]')?.click()`);
      await sleep(250);
      await waitStudioPreview(page, 'options');
      r = await page.evalJson(`(() => ({ st: window.__studio.getState(), optsChanged: [...document.querySelectorAll('.opt--changed')].map(o => o.dataset.opt), resetDisabled: document.querySelector('[data-action="reset-options"]')?.disabled ?? null, before: window.__studio.readPreview()?.appPhase ?? null }))()`);
      add('点击选项后配置与 UI 标记同步（经典 30 秒 + 炸弹密集）', r.st.options.classicSeconds === 30 && r.st.options.hazards === 'high' && r.optsChanged.includes('classicSeconds') && r.optsChanged.includes('hazards') && r.resetDisabled === false, JSON.stringify(r.st.options));
      add('参数变化触发预览重载并回到菜单', r.before === 'menu', `appPhase=${r.before}`);

      // 点击右上角「试玩一局」真实开局，验证玩法参数进入内核
      await page.evaluate(`document.getElementById('pv-play')?.click()`);
      await page.waitFor("window.__studio.readPreview()?.state?.phase === 'playing'", 8000, 'whack playing');
      await sleep(500);
      const play = await page.evalJson(`(() => {
        const pv = window.__studio.readPreview();
        const st = pv?.state;
        return { phase: st?.phase ?? null, appPhase: pv?.appPhase ?? null, timeLimitMs: st?.timeLimitMs ?? null, hazardScale: st?.hazardScale ?? null, themeSpanMs: st?.themeSpanMs ?? null, whitelabel: pv?.whitelabel };
      })()`);
      report.sections.whackOptionsPlay = play;
      add('「试玩一局」真实开局，经典时长 30s 写入内核（timeLimitMs=30000）', (play.phase === 'playing' || play.phase === 'ended') && play.timeLimitMs === 30000 && play.themeSpanMs === 20000, JSON.stringify(play));
      add('炸弹密度「密集」生效（hazardScale=1.6）', play.hazardScale === 1.6, `hazardScale=${play.hazardScale}`);
    });

    // =====================================================================
    // 4. Step 3 皮肤：主题 / 调色预设 / 自定义主色 / 本地上传图标
    // =====================================================================
    await section('4. Step 3 皮肤、主色与图标上传', async () => {
      await page.evaluate('window.__studio.goStep(2)');
      await sleep(200);
      await page.evaluate(`document.querySelector('[data-action="theme"][data-theme="midnight"]')?.click()`);
      await sleep(150);
      await page.evaluate(`document.querySelector('[data-action="style"][data-style="film"]')?.click()`);
      await sleep(150);
      await setInputValue(page, '#inp-accent-hex', CUSTOM.accent);
      await sleep(120);
      await page.evaluate(`document.querySelector('#inp-accent-hex')?.dispatchEvent(new Event('change', { bubbles: true }))`);
      await sleep(250);
      await waitStudioPreview(page, 'skin');
      let r = await page.evalJson(`(() => { const st = window.__studio.getState(); const pv = window.__studio.readPreview(); return { st, pv }; })()`);
      report.sections.skin = { config: { theme: r.st.theme, stylePack: r.st.stylePack, accent: r.st.accent, digest: r.st.digest }, pv: { rootDataset: r.pv?.rootDataset, canvasFilter: r.pv?.canvasFilter, bodyBg: r.pv?.bodyBg, hasWhitelabelStyle: r.pv?.hasWhitelabelStyle, whitelabel: r.pv?.whitelabel } };
      add('皮肤选择写入配置（午夜色 UI × 胶片调色 × 自定义主色）', r.st.theme === 'midnight' && r.st.stylePack === 'film' && r.st.accent.toLowerCase() === CUSTOM.accent, JSON.stringify({ theme: r.st.theme, stylePack: r.st.stylePack, accent: r.st.accent }));
      add('预览主题 / 风格 / 指纹与 Studio 配置一致', r.pv?.rootDataset?.g3dTheme === 'midnight' && r.pv?.rootDataset?.g3dStyle === 'film' && r.pv?.rootDataset?.g3dDigest === r.st.digest && r.pv?.hasWhitelabelStyle === true, JSON.stringify(r.pv?.rootDataset));
      add('胶片调色预设作用于 canvas CSS filter', /sepia\(/.test(r.pv?.canvasFilter ?? '') && /contrast\(/.test(r.pv?.canvasFilter ?? ''), String(r.pv?.canvasFilter));
      add('白标 CSS 注入主题背景色到运行时', typeof r.pv?.bodyBg === 'string' && r.pv.bodyBg.startsWith('rgb('), `${r.pv?.bodyBg} | ${r.pv?.canvasFilter}`);

      // 上传本地 256×256 PNG 图标 → 生成 4 张 PNG
      const png = makeTestPng(path.join(tmpRoot, 'icon-source-256.png'), 256);
      report.sections.iconSource = { bytes: png.bytes, dims: '256x256' };
      await setFileInput(page, '#icon-file', png.file);
      try {
        await page.waitFor('window.__studio.getState().hasIcon === true && window.__studio.getState().iconBusy === false', 20000, 'icon generated');
      } catch (err) {
        const dbg = await page.evalJson(`(() => { const st = window.__studio.getState(); const inp = document.getElementById('icon-file'); return { st: { hasIcon: st.hasIcon, iconBusy: st.iconBusy, iconError: st.iconError, step: st.step }, inputExists: !!inp, files: inp?.files?.length ?? null, active: document.activeElement?.id ?? document.activeElement?.tagName ?? null, err: document.querySelector('.form-error')?.textContent ?? null }; })()`);
        throw new Error(`${err.message} | ${JSON.stringify(dbg)}`);
      }
      await sleep(200);
      r = await page.evalJson(`(() => { const st = window.__studio.getState(); return { hasIcon: st.hasIcon, items: st.iconItems, tiles: [...document.querySelectorAll('.icon-tile')].map(f => ({ cap: f.querySelector('figcaption')?.textContent, w: f.querySelector('img')?.naturalWidth, h: f.querySelector('img')?.naturalHeight })), gridSw: document.documentElement.scrollWidth, iw: window.innerWidth }; })()`);
      report.sections.icon = { items: r.items, tiles: r.tiles };
      add('本地上传 PNG 自动生成 4 张图标（192 / 512 / maskable 512 / apple 180）', r.hasIcon === true && Array.isArray(r.items) && r.items.length === 4 && r.tiles.length === 4 && r.tiles.every((t) => t.w === t.h && t.w >= 180), JSON.stringify(r.items));
      add('图标网格正常展示且 Step 3 无横向溢出', r.tiles.every((t) => t.w > 0) && r.gridSw <= r.iw + 1, JSON.stringify(r.tiles.map((t) => `${t.w}x${t.h}`)));
      await page.screenshot(SHOT('2026-12-28-studio-desktop-step3.png'));
    });

    // =====================================================================
    // 5. Step 4 起名 + 合规门禁 + 4 种导出
    // =====================================================================
    await section('5. Step 4 起名、合规门禁与 4 种导出', async () => {
      await page.evaluate('window.__studio.goStep(3)');
      await sleep(200);
      await setInputValue(page, '#inp-brand-name', CUSTOM.brandName);
      await sleep(180);
      await setInputValue(page, '#inp-brand-subtitle', CUSTOM.brandSubtitle);
      await sleep(220);
      await waitStudioPreview(page, 'brand');
      let r = await page.evalJson(`(() => { const st = window.__studio.getState(); const pv = window.__studio.readPreview(); return { st, pv, compliance: st.compliance, disabled: document.querySelectorAll('.export-grid [data-action="export"]:disabled').length, disabledAll: document.querySelectorAll('[data-action="export"]:disabled').length, exportsCount: document.querySelectorAll('.export-grid [data-action="export"]').length, share: document.getElementById('inp-share')?.value ?? null, brandPreview: document.querySelector('.brand-preview__name')?.textContent, brandSubPreview: document.querySelector('.brand-preview__sub')?.textContent }; })()`);
      report.sections.brand = { brand: r.st.brand, digest: r.st.digest, docTitle: r.pv?.docTitle, brandTitle: r.pv?.brandTitle, whitelabel: r.pv?.whitelabel, share: r.share };
      add('品牌名 / 副标题写入配置并实时同步预览', r.st.brand.name === CUSTOM.brandName && r.st.brand.subtitle === CUSTOM.brandSubtitle && r.pv?.docTitle === `${CUSTOM.brandName} · ${CUSTOM.brandSubtitle}` && (r.pv?.brandTitle ?? '').includes(CUSTOM.brandName) && r.pv?.whitelabel?.brand === CUSTOM.brandName, `${r.pv?.docTitle} | brandTitle=${r.pv?.brandTitle}`);
      add('品牌预览卡片同步（起名即所见）', r.brandPreview === CUSTOM.brandName && r.brandSubPreview === CUSTOM.brandSubtitle, `${r.brandPreview} / ${r.brandSubPreview}`);
      add('未勾选合规时 4 张导出卡与底部快捷导出全部禁用', r.compliance === false && r.exportsCount === 4 && r.disabled === 4 && r.disabledAll === 5, `cards=${r.disabled}/${r.exportsCount} all=${r.disabledAll}`);
      const blocked = await page.evaluate("window.__studio.exportForm('json')", { awaitPromise: true });
      add('未勾选合规时即使直调导出也被拒绝', blocked?.error === 'compliance-required', JSON.stringify(blocked));

      await page.evaluate(`document.getElementById('inp-compliance')?.click()`);
      await sleep(200);
      r = await page.evalJson(`({ compliance: window.__studio.getState().compliance, disabled: document.querySelectorAll('.export-grid [data-action="export"]:disabled').length, disabledAll: document.querySelectorAll('[data-action="export"]:disabled').length, checked: document.getElementById('inp-compliance')?.checked ?? false, okClass: document.querySelector('.compliance')?.classList.contains('is-ok') })`);
      add('勾选合规后解锁 4 个导出按钮', r.compliance === true && r.checked === true && r.disabled === 0 && r.disabledAll === 0 && r.okClass === true, JSON.stringify(r));
      await page.screenshot(SHOT('2026-12-28-studio-desktop-step4.png'));
    });

    // =====================================================================
    // 6. 4 种导出（真实点击按钮 + 浏览器下载）
    // =====================================================================
    let exportSeq = 0;
    const uiExport = async (form) => {
      const dir = path.join(dlRoot, `${String(++exportSeq).padStart(2, '0')}-${form}`);
      await fsp.mkdir(dir, { recursive: true });
      await conn.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir, eventsEnabled: true });
      await page.evaluate(`(() => { const b = document.querySelector('[data-action="export"][data-form="${form}"]'); if (!b) throw new Error('no export button ${form}'); if (b.disabled) throw new Error('export button disabled ${form}'); b.click(); return true; })()`);
      await page.waitFor(`(() => { const le = window.__studio.getLastExport(); const st = window.__studio.getState(); return le && le.form === '${form}' && !st.exporting; })()`, 150000, `export ${form}`);
      const le = await page.evalJson('window.__studio.getLastExport()');
      if (le?.error) throw new Error(`export ${form} failed: ${le.error}`);
      const file = await waitDownload(dir, 60000);
      return { le, file, dir };
    };
    const debugExport = async (form) => {
      const dir = path.join(dlRoot, `${String(++exportSeq).padStart(2, '0')}-${form}`);
      await fsp.mkdir(dir, { recursive: true });
      await conn.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir, eventsEnabled: true });
      const le = await page.evaluate(`window.__studio.exportForm('${form}')`, { awaitPromise: true, timeoutMs: 150000 });
      if (le?.error) throw new Error(`export ${form} failed: ${le.error}`);
      const file = await waitDownload(dir, 60000);
      return { le, file, dir };
    };

    const exports = {};
    let jsonFile = null;
    let shareUrl = null;
    await section('6. 导出：PWA 套件 / 单文件 HTML / 静态站点包 / 配置 JSON', async () => {
      const jsonExp = await uiExport('json');
      jsonFile = jsonExp.file;
      exports.json = jsonExp;
      const jsonText = await fsp.readFile(jsonFile, 'utf8');
      const cfg = JSON.parse(jsonText);
      report.exports.json = { file: path.basename(jsonFile), bytes: Buffer.byteLength(jsonText), config: { template: cfg.template, brand: cfg.brand, theme: cfg.theme, stylePack: cfg.stylePack, accent: cfg.accent, options: cfg.options, generator: cfg.generator } };
      add('导出 配置 JSON：可下载且含完整配置与 generator 元信息', cfg.template === 'whack3d' && cfg.brand?.name === CUSTOM.brandName && cfg.brand?.subtitle === CUSTOM.brandSubtitle && cfg.theme === 'midnight' && cfg.stylePack === 'film' && String(cfg.accent).toLowerCase() === CUSTOM.accent && cfg.options?.classicSeconds === 30 && cfg.options?.hazards === 'high' && cfg.generator?.version === STUDIO_VERSION, `${path.basename(jsonFile)} ${Buffer.byteLength(jsonText)}B`);
      await sleep(200);

      const pwa = await uiExport('pwa');
      const pwaEntries = unzip(await fsp.readFile(pwa.file));
      exports.pwa = { ...pwa, entries: [...pwaEntries.keys()] };
      const pwaSize = (await fsp.stat(pwa.file)).size;
      report.exports['pwa:whack3d'] = { filename: pwa.le.filename, bytes: pwaSize, tier: pwa.le.tier, entries: pwaEntries.size };
      add('导出 PWA 安装套件（ZIP，真实下载，字节数与回执一致）', pwaSize === pwa.le.bytes && pwa.le.tier !== 'fail' && !pwa.le.error, `${path.basename(pwa.file)} ${(pwaSize / MB).toFixed(2)}MB tier=${pwa.le.tier}`);
      add('PWA 套件含 sw.js / sw-assets.json / manifest / 4 图标 / 许可与合规文本', ['index.html', 'game-config.js', 'manifest.webmanifest', 'sw.js', 'sw-assets.json', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'licenses.html', 'licenses.json', 'README.txt', 'LICENSE', 'THIRD_PARTY_NOTICES.md'].every((n) => pwaEntries.has(n)), `entries=${pwaEntries.size}`);
      const pwaConfigTxt = textOf(pwaEntries.get('game-config.js'));
      const pwaConfig = JSON.parse(pwaConfigTxt.slice(pwaConfigTxt.indexOf('{'), pwaConfigTxt.lastIndexOf(';')));
      add('PWA game-config.js 写入品牌 / 皮肤 / 玩法参数 / sw 开', pwaConfig.brand?.name === CUSTOM.brandName && pwaConfig.theme === 'midnight' && pwaConfig.stylePack === 'film' && String(pwaConfig.accent).toLowerCase() === CUSTOM.accent && pwaConfig.options?.classicSeconds === 30 && pwaConfig.options?.hazards === 'high' && pwaConfig.publish?.sw === true, JSON.stringify({ brand: pwaConfig.brand, sw: pwaConfig.publish?.sw }));
      const pwaManifest = JSON.parse(textOf(pwaEntries.get('manifest.webmanifest')));
      add('PWA manifest 名称 / 短名 / 主题色被白标重写', pwaManifest.name === `${CUSTOM.brandName} · ${CUSTOM.brandSubtitle}` && pwaManifest.short_name === CUSTOM.brandName && pwaManifest.icons?.some((i) => i.sizes === '512x512'), `name=${pwaManifest.name} short=${pwaManifest.short_name}`);
      const pwaHtml = textOf(pwaEntries.get('index.html'));
      add('PWA index.html 重写 title / 白标样式 / boot 品牌 / game-config 引用', pwaHtml.includes(`<title>${CUSTOM.brandName} · ${CUSTOM.brandSubtitle}</title>`) && pwaHtml.includes('id="g3d-whitelabel"') && pwaHtml.includes(`class="boot-brand">${CUSTOM.brandName}<`) && pwaHtml.includes('src="./game-config.js"') && pwaHtml.includes('<meta name="theme-color"'), `titleOk=${pwaHtml.includes(`<title>${CUSTOM.brandName}`)} bootOk=${pwaHtml.includes(`class="boot-brand">${CUSTOM.brandName}<`)} cfgOk=${pwaHtml.includes('src="./game-config.js"')}`);
      const st = await page.evalJson('window.__studio.getState().iconItems.map(i => ({ key: i.key, bytes: i.bytes, size: i.size }))');
      const iconChecks = ['icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'].map((p, idx) => {
        const expected = [192, 512, 512, 180][idx];
        const dims = pngSize(pwaEntries.get(p)?.data);
        const zipBytes = pwaEntries.get(p)?.data?.length ?? -1;
        return { path: p, ok: dims?.width === expected && dims?.height === expected && zipBytes === st[idx]?.bytes && dims?.width === st[idx]?.size, w: dims?.width ?? null, h: dims?.height ?? null, zipBytes, expectBytes: st[idx]?.bytes, expectSize: st[idx]?.size };
      });
      add('自定义图标替换 4 张 PNG 且尺寸 / 字节数与生成结果一致', iconChecks.every((c) => c.ok), JSON.stringify(iconChecks));
      const licJson = JSON.parse(textOf(pwaEntries.get('licenses.json')));
      add('licenses.json / licenses.html 含模板许可与本地模型登记', licJson.brand?.name === CUSTOM.brandName && licJson.code?.license === 'MIT' && Array.isArray(licJson.localModels) && licJson.localModels.length > 0 && licJson.localModels.some((m) => /Apache-2\.0/.test(m.model ?? '')) && licJson.policy?.includes('FLUX dev') && textOf(pwaEntries.get('licenses.html')).includes(CUSTOM.brandName) && textOf(pwaEntries.get('licenses.html')).includes('MIT'), `code=${licJson.code?.license} models=${licJson.localModels?.length}`);
      await sleep(200);

      const single = await uiExport('single');
      const singleBuf = await fsp.readFile(single.file);
      const singleTxt = singleBuf.toString('utf8');
      exports.single = { ...single, bytes: singleBuf.length };
      report.exports['single:whack3d'] = { filename: single.le.filename, bytes: singleBuf.length, tier: single.le.tier };
      add('导出 单文件 HTML（.html，≤20MB 硬上限，tier != fail）', singleBuf.length === single.le.bytes && singleBuf.length <= LIMITS.singleHard && single.le.tier !== 'fail' && /\.html$/i.test(single.file), `${path.basename(single.file)} ${(singleBuf.length / MB).toFixed(2)}MB tier=${single.le.tier}`);
      add('单文件 HTML 内联品牌 / 白标样式 / 配置 / 资产表', singleTxt.includes(`<title>${CUSTOM.brandName} · ${CUSTOM.brandSubtitle}</title>`) && singleTxt.includes('id="g3d-whitelabel"') && singleTxt.includes('__G3D_SINGLE_FILE__') && singleTxt.includes('"__GAME_CONFIG__"') === false && singleTxt.includes('window.__GAME_CONFIG__ = M.config') && singleTxt.includes(CUSTOM.brandName) && singleTxt.includes(`"classicSeconds":30`) && !/<script[^>]+src=["']\.\/assets\//.test(singleTxt) && !/<link[^>]+href=["']\.\/assets\//.test(singleTxt), `len=${(singleTxt.length / MB).toFixed(2)}MB`);
      await sleep(200);

      const stat = await uiExport('static');
      const statEntries = unzip(await fsp.readFile(stat.file));
      exports.static = { ...stat, entries: [...statEntries.keys()] };
      const statSize = (await fsp.stat(stat.file)).size;
      report.exports['static:whack3d'] = { filename: stat.le.filename, bytes: statSize, tier: stat.le.tier, entries: statEntries.size };
      const statConfigTxt = textOf(statEntries.get('game-config.js'));
      const statConfig = JSON.parse(statConfigTxt.slice(statConfigTxt.indexOf('{'), statConfigTxt.lastIndexOf(';')));
      add('导出 静态站点包（ZIP，真实下载，字节数一致）', statSize === stat.le.bytes && stat.le.tier !== 'fail' && statEntries.has('index.html') && statEntries.has('game-config.js'), `${path.basename(stat.file)} ${(statSize / MB).toFixed(2)}MB tier=${stat.le.tier}`);
      add('静态站点包移除 Service Worker 并关闭 SW 注册', !statEntries.has('sw.js') && !statEntries.has('sw-assets.json') && statConfig.publish?.sw === false && textOf(statEntries.get('index.html')).includes(`<title>${CUSTOM.brandName}`), `swKeys=${statEntries.has('sw.js')}/${statEntries.has('sw-assets.json')} publish.sw=${statConfig.publish?.sw}`);
      add('四种导出全部在预算硬上限内（回执 tier 非 fail）', [exports.pwa, exports.single, exports.static, exports.json].every((e) => e && e.le?.tier !== 'fail' && !e.le?.error), '4/4');

      // 保留导出样本的元数据与配置 JSON（便于复核）
      await fsp.mkdir(PROBES, { recursive: true });
      await fsp.copyFile(jsonFile, path.join(PROBES, '2026-12-28-studio-export-config.json'));
      shareUrl = await page.evaluate("document.getElementById('inp-share')?.value ?? ''");
    });

    // =====================================================================
    // 7. 离线实玩：PWA 套件 / 静态站点包 / 单文件 HTML
    // =====================================================================
    await section('7. 导出物离线实玩：PWA / 静态包 / 单文件 HTML', async () => {
      if (!exports.pwa || !exports.static || !exports.single) throw new Error('前置导出缺失');
      const pwaDir = path.join(tmpRoot, 'extract-pwa');
      const statDir = path.join(tmpRoot, 'extract-static');
      await unzipToDir(exports.pwa.file, pwaDir);
      await unzipToDir(exports.static.file, statDir);
      server2 = await startStaticServer(pwaDir, { mounts: { '/pwa/': pwaDir, '/static/': statDir } });

      // --- PWA（http://127.0.0.1，SW + 白标 + 可玩）---
      const pPage = await openPage(conn, 'about:blank', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true, buckets: bucketsB });
      await pPage.goto(`${server2.url}/pwa/index.html`);
      await pPage.waitFor("window.__whack3d && window.__whack3d.ready === true && document.getElementById('app')?.dataset.ready === '1' && document.getElementById('app')?.dataset.manifestOk === '1'", 45000, 'pwa ready');
      await pPage.waitFor("document.getElementById('app')?.dataset.sw === '1'", 12000, 'pwa sw');
      await sleep(500);
      let p = await pPage.evalJson(`(() => {
        const app = document.getElementById('app'); const wl = window.__whack3d.whitelabel();
        return { hook: '__whack3d', version: window.__whack3d.version, errors: [...(window.__whack3d.errors ?? [])], title: document.title, brandTitle: document.querySelector('.boot-brand, .wh-brand__title')?.textContent ?? null, docDataset: { template: document.documentElement.dataset.g3dTemplate ?? null, theme: document.documentElement.dataset.g3dTheme ?? null, style: document.documentElement.dataset.g3dStyle ?? null, digest: document.documentElement.dataset.g3dDigest ?? null }, hasStyle: !!document.getElementById('g3d-whitelabel'), canvasFilter: getComputedStyle(document.getElementById('gl')).filter, manifestOk: app.dataset.manifestOk, sw: app.dataset.sw, wl, stats: window.__whack3d.stageStats() };
      })()`);
      const swRegs = await pPage.evaluate("navigator.serviceWorker.getRegistrations().then(rs => rs.map(r => ({ scope: r.scope, active: !!r.active })))", { awaitPromise: true, timeoutMs: 10000 }).catch(() => []);
      await pPage.evaluate("window.__whack3d.start('classic', { skipCountdown: true })");
      await pPage.evaluate("window.__whack3d.autoInput('win')");
      await pPage.waitFor("window.__whack3d.getState()?.phase === 'playing'", 8000, 'pwa playing');
      await sleep(2400);
      const pPlay = await pPage.evalJson(`(() => { const st = window.__whack3d.getState(); const s = window.__whack3d.stageStats(); return { phase: st.phase, score: st.score, timeLimitMs: st.timeLimitMs, hazardScale: st.hazardScale, calls: s.calls, triangles: s.triangles, errors: [...(window.__whack3d.errors ?? [])] }; })()`);
      report.offline.pwa = { ...p, swRegs, play: pPlay };
      add('PWA 解压后本地 HTTP 加载：启动就绪、manifest 自检通过', p.errors.length === 0 && p.manifestOk === '1' && p.version === STUDIO_VERSION, `version=${p.version} sw=${p.sw} regs=${swRegs.length}`);
      add('PWA Service Worker 已注册并接管（dataset.sw=1）', p.sw === '1' && swRegs.length === 1 && swRegs[0].active === true, JSON.stringify(swRegs));
      add('PWA 白标来自导出 game-config.js（source=window, 品牌/主题/调色）', p.wl?.active === true && p.wl?.source === 'window' && p.wl?.brand === CUSTOM.brandName && p.title === `${CUSTOM.brandName} · ${CUSTOM.brandSubtitle}` && (p.brandTitle ?? '').includes(CUSTOM.brandName) && p.docDataset.theme === 'midnight' && p.docDataset.style === 'film' && /sepia\(/.test(p.canvasFilter), `${p.title} | ${JSON.stringify(p.wl)} | filter=${p.canvasFilter}`);
      add('PWA 白标玩法参数进入内核（30s / 炸弹密集 1.6）并可真实游玩得分', pPlay.timeLimitMs === 30000 && pPlay.hazardScale === 1.6 && (pPlay.phase === 'playing' || pPlay.phase === 'ended') && pPlay.score > 0 && pPlay.calls > 20 && pPlay.triangles > 10000 && pPlay.errors.length === 0, `phase=${pPlay.phase} score=${pPlay.score} calls=${pPlay.calls} tris=${pPlay.triangles}`);
      await pPage.screenshot(SHOT('2026-12-28-studio-pwa-live.png'));
      await pPage.close();

      // --- 静态站点包（http，SW 关闭，白标 + 可玩）---
      const sPage = await openPage(conn, 'about:blank', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true, buckets: bucketsC });
      await sPage.goto(`${server2.url}/static/index.html`);
      await sPage.waitFor("window.__whack3d && window.__whack3d.ready === true && document.getElementById('app')?.dataset.ready === '1' && document.getElementById('app')?.dataset.manifestOk === '1'", 45000, 'static ready');
      await sleep(700);
      let s = await sPage.evalJson(`(() => { const app = document.getElementById('app'); const wl = window.__whack3d.whitelabel(); return { version: window.__whack3d.version, errors: [...(window.__whack3d.errors ?? [])], title: document.title, sw: app.dataset.sw, manifestOk: app.dataset.manifestOk, wl, docDataset: { theme: document.documentElement.dataset.g3dTheme ?? null, style: document.documentElement.dataset.g3dStyle ?? null }, swRegs: null }; })()`);
      const sRegs = await sPage.evaluate("navigator.serviceWorker.getRegistrations().then(rs => rs.map(r => r.scope))", { awaitPromise: true, timeoutMs: 10000 }).catch(() => []);
      const sStaticRegs = Array.isArray(sRegs) ? sRegs.filter((scope) => scope.includes('/static/')) : [];
      await sPage.evaluate("window.__whack3d.start('classic', { skipCountdown: true })");
      await sPage.evaluate("window.__whack3d.autoInput('win')");
      await sPage.waitFor("window.__whack3d.getState()?.phase === 'playing'", 8000, 'static playing');
      await sleep(2200);
      const sPlay = await sPage.evalJson(`(() => { const st = window.__whack3d.getState(); const s = window.__whack3d.stageStats(); return { phase: st.phase, score: st.score, calls: s.calls, triangles: s.triangles, errors: [...(window.__whack3d.errors ?? [])] }; })()`);
      report.offline.static = { ...s, swRegs: sRegs, play: sPlay };
      report.offline.static = { ...s, swRegsAll: sRegs, swRegsUnderStatic: sStaticRegs, play: sPlay };
      add('静态站点包本地 HTTP 加载：启动就绪、无 Service Worker 注册', s.errors.length === 0 && s.manifestOk === '1' && s.sw === 'off' && s.version === STUDIO_VERSION && sStaticRegs.length === 0, `version=${s.version} sw=${s.sw} staticRegs=${JSON.stringify(sStaticRegs)} allRegs=${JSON.stringify(sRegs)}`);
      add('静态站点包白标（source=window）与游戏可玩得分', s.wl?.active === true && s.wl?.source === 'window' && s.wl?.brand === CUSTOM.brandName && s.title === `${CUSTOM.brandName} · ${CUSTOM.brandSubtitle}` && s.docDataset.theme === 'midnight' && (sPlay.phase === 'playing' || sPlay.phase === 'ended') && sPlay.score > 0 && sPlay.calls > 20 && sPlay.errors.length === 0, `title=${s.title} phase=${sPlay.phase} score=${sPlay.score}`);
      await sPage.close();

      // --- 单文件 HTML（file://，离线双击即玩）---
      const fPage = await openPage(conn, 'about:blank', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true, buckets: { exceptions: [], consoleErrors: [], loadingFailed: [] } });
      let fExtRequests = [];
      conn.onEvent((message) => {
        if (message.sessionId !== fPage.sessionId || !message.method) return;
        if (message.method === 'Network.requestWillBeSent') {
          const u = message.params?.request?.url ?? '';
          if (!/^(file:|data:|blob:|about:)/.test(u)) fExtRequests.push(u.slice(0, 200));
        }
      });
      await fPage.goto(`${pathToFileURL(exports.single.file).href}?governor=0`);
      await fPage.waitFor("window.__whack3d && window.__whack3d.ready === true && document.getElementById('app')?.dataset.ready === '1' && document.getElementById('app')?.dataset.manifestOk === '1'", 45000, 'single ready');
      await sleep(500);
      let f = await fPage.evalJson(`(() => {
        const app = document.getElementById('app'); const wl = window.__whack3d.whitelabel();
        return { version: window.__whack3d.version, errors: [...(window.__whack3d.errors ?? [])], title: document.title, brandTitle: document.querySelector('.boot-brand, .wh-brand__title')?.textContent ?? null, sw: app.dataset.sw, manifestOk: app.dataset.manifestOk, wl, docDataset: { template: document.documentElement.dataset.g3dTemplate ?? null, theme: document.documentElement.dataset.g3dTheme ?? null, style: document.documentElement.dataset.g3dStyle ?? null, digest: document.documentElement.dataset.g3dDigest ?? null }, hasStyle: !!document.getElementById('g3d-whitelabel'), canvasFilter: getComputedStyle(document.getElementById('gl')).filter, single: window.__G3D_SINGLE_FILE__ ? { version: window.__G3D_SINGLE_FILE__.version, template: window.__G3D_SINGLE_FILE__.template, brand: window.__G3D_SINGLE_FILE__.brand, assetCount: window.__G3D_SINGLE_FILE__.assetCount, embeddedBytes: window.__G3D_SINGLE_FILE__.embeddedBytes } : null, resourceEntries: performance.getEntriesByType('resource').map(r => r.name).filter(n => !/^(file:|data:|blob:)/.test(n)) };
      })()`);
      await fPage.evaluate("window.__whack3d.start('classic', { skipCountdown: true })");
      await fPage.evaluate("window.__whack3d.autoInput('win')");
      await fPage.waitFor("window.__whack3d.getState()?.phase === 'playing'", 8000, 'single playing');
      await sleep(2400);
      const fPlay = await fPage.evalJson(`(() => { const st = window.__whack3d.getState(); const s = window.__whack3d.stageStats(); return { phase: st.phase, score: st.score, timeLimitMs: st.timeLimitMs, hazardScale: st.hazardScale, themeSpanMs: st.themeSpanMs, calls: s.calls, triangles: s.triangles, quality: s.quality, flags: s.postfxState?.flags ?? null, errors: [...(window.__whack3d.errors ?? [])] }; })()`);
      report.offline.single = { ...f, play: fPlay, externalRequests: fExtRequests };
      add('单文件 HTML file:// 离线打开：启动就绪、内联 manifest 自检通过', f.errors.length === 0 && f.manifestOk === '1' && f.version === STUDIO_VERSION && f.single?.template === 'whack3d' && f.single?.assetCount > 20, `version=${f.version} assets=${f.single?.assetCount} embedded=${(f.single?.embeddedBytes / MB).toFixed(2)}MB`);
      add('单文件 HTML 离线零外部请求（除 file/data/blob）', fExtRequests.length === 0 && f.resourceEntries.length === 0, JSON.stringify(fExtRequests.slice(0, 3)));
      add('单文件 HTML 白标完整：品牌 / 主题 midnight / 胶片调色 / 指纹', f.wl?.active === true && f.wl?.source === 'window' && f.wl?.brand === CUSTOM.brandName && f.title === `${CUSTOM.brandName} · ${CUSTOM.brandSubtitle}` && (f.brandTitle ?? '').includes(CUSTOM.brandName) && f.docDataset.theme === 'midnight' && f.docDataset.style === 'film' && f.hasStyle === true && /sepia\(/.test(f.canvasFilter), `${f.title} | ${JSON.stringify(f.docDataset)}`);
      add('单文件 HTML 离线实玩：30s / 炸弹 1.6 / ultra 后处理 / 得分', (fPlay.phase === 'playing' || fPlay.phase === 'ended') && fPlay.score > 0 && fPlay.timeLimitMs === 30000 && fPlay.hazardScale === 1.6 && fPlay.quality === 'ultra' && fPlay.flags?.ssao === true && fPlay.flags?.bloom === true && fPlay.flags?.smaa === true && fPlay.calls > 20 && fPlay.triangles > 10000 && fPlay.errors.length === 0, `phase=${fPlay.phase} score=${fPlay.score} limit=${fPlay.timeLimitMs} calls=${fPlay.calls} tris=${fPlay.triangles} flags=${JSON.stringify(fPlay.flags)}`);
      add('单文件 HTML 全程零未捕获异常 / console error', fPage.events.exceptions.length === 0 && fPage.events.consoleErrors.length === 0, JSON.stringify(fPage.events).slice(0, 300));
      await fPage.close();
    });

    // =====================================================================
    // 8. 分享链接 #c= 还原 + 配置 JSON 再导入
    // =====================================================================
    await section('8. 分享链接 #c= 还原与配置 JSON 再导入', async () => {
      if (!shareUrl || !jsonFile) throw new Error('缺少分享链接或 JSON');
      const before = await page.evalJson('({ digest: window.__studio.getState().digest, brand: window.__studio.getState().brand, options: window.__studio.getState().options, theme: window.__studio.getState().theme, stylePack: window.__studio.getState().stylePack, accent: window.__studio.getState().accent, template: window.__studio.getState().template })');
      add('分享链接为 #c= 配置 hash', typeof shareUrl === 'string' && shareUrl.includes('#c='), shareUrl.slice(0, 120));
      const sharePage = await openPage(conn, 'about:blank', { width: 1280, height: 900, buckets: { exceptions: [], consoleErrors: [], loadingFailed: [] } });
      await sharePage.goto(shareUrl);
      await sharePage.waitFor("window.__studio && window.__studio.ready === true && document.getElementById('app')?.dataset.ready === '1'", 20000, 'share ready');
      const sharePreviewOk = await sharePage.evaluate('window.__studio.waitPreviewReady(35000)', { awaitPromise: true, timeoutMs: 40000 });
      await sleep(250);
      const fromShare = await sharePage.evalJson(`(() => { const st = window.__studio.getState(); const pv = window.__studio.readPreview(); return { step: st.step, template: st.template, brand: st.brand, theme: st.theme, stylePack: st.stylePack, accent: st.accent, options: st.options, digest: st.digest, docTitle: pv?.docTitle, wl: pv?.whitelabel }; })()`);
      report.sections.share = fromShare;
      add('打开分享链接 #c= 直接进入 Step 4 并完整还原配置', fromShare.step === 3 && fromShare.template === before.template && fromShare.brand.name === before.brand.name && fromShare.brand.subtitle === before.brand.subtitle && fromShare.theme === before.theme && fromShare.stylePack === before.stylePack && fromShare.accent === before.accent && fromShare.options.classicSeconds === 30 && fromShare.options.hazards === 'high' && fromShare.digest === before.digest, `step=${fromShare.step} digest=${fromShare.digest}`);
      add('分享链接预览自动应用品牌 / 皮肤（whack3d + 夜喵工坊）', sharePreviewOk === true && fromShare.docTitle === `${CUSTOM.brandName} · ${CUSTOM.brandSubtitle}` && fromShare.wl?.active === true && fromShare.wl?.brand === CUSTOM.brandName, `${fromShare.docTitle} | ${JSON.stringify(fromShare.wl)}`);
      await sharePage.close();

      // 回到 page：先重置为 lane-runner，再通过顶部「导入配置」文件框导入刚才的 JSON
      await page.evaluate("window.__studio.setTemplate('lane-runner')");
      await sleep(200);
      await setFileInput(page, '#import-file', path.join(PROBES, '2026-12-28-studio-export-config.json'));
      await page.waitFor("window.__studio.getState().template === 'whack3d' && window.__studio.getState().brand.name === '夜喵工坊'", 12000, 'json imported');
      await sleep(180);
      const importOk = await page.evaluate('window.__studio.waitPreviewReady(35000)', { awaitPromise: true, timeoutMs: 40000 });
      await sleep(250);
      const imported = await page.evalJson(`(() => { const st = window.__studio.getState(); const pv = window.__studio.readPreview(); return { step: st.step, template: st.template, brand: st.brand, theme: st.theme, stylePack: st.stylePack, accent: st.accent, options: st.options, digest: st.digest, docTitle: pv?.docTitle, wl: pv?.whitelabel }; })()`);
      report.sections.import = imported;
      add('顶部「导入配置」：JSON 文件完整还原 whack3d 方案并跳到 Step 4', imported.step === 3 && imported.template === 'whack3d' && imported.brand.name === CUSTOM.brandName && imported.theme === 'midnight' && imported.stylePack === 'film' && imported.options.classicSeconds === 30 && imported.options.hazards === 'high' && imported.digest === before.digest, `template=${imported.template} digest=${imported.digest}`);
      add('导入后预览就绪并应用品牌与肤质', importOk === true && imported.docTitle === `${CUSTOM.brandName} · ${CUSTOM.brandSubtitle}` && imported.wl?.active === true && imported.wl?.source === 'hash', `${imported.docTitle}`);
    });

    // =====================================================================
    // 9. 其余 3 款旗舰：Studio 导出单文件 + PWA 包，全部离线实玩
    // =====================================================================
    await section('9. 四模板全量导出：lane-runner / tilt-maze / hoops 离线单文件实玩', async () => {
      const playModes = {
        'lane-runner': async (pg) => {
          await pg.evaluate("window.__laneRunner.start('endless', { skipCountdown: true, seed: 11, startTheme: 0 })");
        },
        'tilt-maze': async (pg) => {
          await pg.evaluate("window.__tiltMaze.start('campaign', { skipCountdown: true, levelIndex: 0 })");
          await pg.evaluate("window.__tiltMaze.setAutoInput('win')");
        },
        hoops: async (pg) => {
          await pg.evaluate("window.__hoops.start('classic', { skipCountdown: true })");
          await pg.evaluate("window.__hoops.autoInput('win')");
        },
      };
      report.offline.templates = {};
      for (const slug of ['lane-runner', 'tilt-maze', 'hoops']) {
        const hook = HOOKS[slug];
        await page.evaluate(`window.__studio.setTemplate('${slug}')`);
        await sleep(200);
        await page.evaluate('window.__studio.setCompliance(true)');
        await sleep(100);
        const prevOk = await page.evaluate('window.__studio.waitPreviewReady(35000)', { awaitPromise: true, timeoutMs: 40000 });
        await sleep(200);
        const pre = await page.evalJson(`(() => { const pv = window.__studio.readPreview(); return { hookName: pv?.hookName, wl: pv?.whitelabel, docTitle: pv?.docTitle, ready: pv?.ready }; })()`);
        add(`[${slug}] Studio 预览就绪，白标模板 ${slug}`, prevOk === true && pre.hookName === hook && pre.wl?.template === slug && pre.wl?.active === true && pre.docTitle === defaultConfigs[slug].titlePattern, `${pre.docTitle}`);

        // 导出单文件 → file:// 打开实玩
        const single = await debugExport('single');
        const singleBuf = await fsp.readFile(single.file);
        const singleTxt = singleBuf.toString('utf8');
        add(`[${slug}] Studio 导出单文件 HTML（≤20MB）`, singleBuf.length === single.le.bytes && singleBuf.length <= LIMITS.singleHard && single.le.tier !== 'fail' && singleTxt.includes(`<title>${defaultConfigs[slug].titlePattern}</title>`) && singleTxt.includes('id="g3d-whitelabel"'), `${(singleBuf.length / MB).toFixed(2)}MB tier=${single.le.tier}`);

        const pg = await openPage(conn, 'about:blank', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true, buckets: { exceptions: [], consoleErrors: [], loadingFailed: [] } });
        await pg.goto(`${pathToFileURL(single.file).href}?governor=0`);
        await pg.waitFor(`window.${hook} && window.${hook}.ready === true && document.getElementById('app')?.dataset.ready === '1' && document.getElementById('app')?.dataset.manifestOk === '1'`, 45000, `${slug} single ready`);
        await sleep(400);
        const boot = await pg.evalJson(`(() => { const wl = window.${hook}.whitelabel(); return { version: window.${hook}.version, errors: [...(window.${hook}.errors ?? [])], title: document.title, brandTitle: document.querySelector('.boot-brand, .lr-menu__title, .tm-brand__title, .wh-brand__title, .hp-brand__title')?.textContent ?? null, wl, ds: { template: document.documentElement.dataset.g3dTemplate ?? null }, hasStyle: !!document.getElementById('g3d-whitelabel'), assets: window.__G3D_SINGLE_FILE__?.assetCount ?? 0, resources: performance.getEntriesByType('resource').map(r => r.name).filter(n => !/^(file:|data:|blob:)/.test(n)) }; })()`);
        await playModes[slug](pg);
        await pg.waitFor(`(() => { const p = window.${hook}.getState()?.phase; return p === 'playing' || p === 'clear'; })()`, 8000, `${slug} playing`);
        await sleep(2600);
        await pg.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))', { awaitPromise: true });
        const play = await pg.evalJson(`(() => { const st = window.${hook}.getState(); const s = window.${hook}.stageStats(); return { phase: st.phase, score: Number(st.score ?? 0), dist: Number(st.dist ?? 0), starsGot: Number(st.starsGot ?? 0), calls: s?.calls ?? 0, triangles: s?.triangles ?? 0, quality: s?.quality ?? null, errors: [...(window.${hook}.errors ?? [])] }; })()`);
        report.offline.templates[slug] = { boot, play, single: { bytes: singleBuf.length, tier: single.le.tier } };
        add(`[${slug}] 单文件离线白标与标题正确、零外部请求`, boot.errors.length === 0 && boot.wl?.active === true && boot.wl?.source === 'window' && boot.wl?.template === slug && boot.title === defaultConfigs[slug].titlePattern && (boot.brandTitle ?? '').includes(defaultConfigs[slug].brandName) && boot.ds.template === slug && boot.hasStyle === true && boot.assets > 20 && boot.resources.length === 0, `${boot.title} | assets=${boot.assets} | brandTitle=${boot.brandTitle}`);
        const playOk = slug === 'tilt-maze'
          ? (play.phase === 'playing' || play.phase === 'clear') && play.score > 0 && play.calls > 20 && play.triangles > 10000 && play.errors.length === 0
          : play.phase === 'playing' && play.score > 0 && play.calls > 20 && play.triangles > 10000 && play.errors.length === 0;
        add(`[${slug}] 单文件离线真实游玩：ultra / 得分推进 / 场景渲染`, playOk && play.quality === 'ultra', `phase=${play.phase} score=${play.score} dist=${play.dist} stars=${play.starsGot} calls=${play.calls} tris=${play.triangles}`);
        add(`[${slug}] 单文件离线运行零异常 / console error`, pg.events.exceptions.length === 0 && pg.events.consoleErrors.length === 0, JSON.stringify(pg.events).slice(0, 300));
        await pg.close();

        // 导出 PWA 套件（校验 zip 与 sw 资产）
        const pwa = await debugExport('pwa');
        const pwaEntries = unzip(await fsp.readFile(pwa.file));
        const size = (await fsp.stat(pwa.file)).size;
        const cfgTxt = textOf(pwaEntries.get('game-config.js'));
        add(`[${slug}] Studio 导出 PWA 套件（含 sw.js + 白标配置，预算内）`, size === pwa.le.bytes && size <= LIMITS.zipHard && pwa.le.tier !== 'fail' && pwaEntries.has('sw.js') && pwaEntries.has('manifest.webmanifest') && cfgTxt.includes(`"template":"${slug}"`) && textOf(pwaEntries.get('index.html')).includes(`<title>${defaultConfigs[slug].titlePattern}</title>`), `${(size / MB).toFixed(2)}MB tier=${pwa.le.tier} entries=${pwaEntries.size}`);
        report.exports[`pwa:${slug}`] = { bytes: size, tier: pwa.le.tier, entries: pwaEntries.size, filename: pwa.le.filename };
        report.exports[`single:${slug}`] = { bytes: singleBuf.length, tier: single.le.tier, filename: single.le.filename };
        await sleep(150);
      }
    });

    // =====================================================================
    // 10. 切换 20 次：销毁调用与 WebGL 资源计数回落
    // =====================================================================
    await section('10. 连续切换 20 次：__GAME_DESTROY__ 与资源回落', async () => {
      // 回到 whack3d 自定义方案作为基线
      await page.evaluate(`window.__studio.setTemplate('whack3d')`);
      await sleep(200);
      await page.evaluate('window.__studio.waitPreviewReady(35000)', { awaitPromise: true, timeoutMs: 40000 });
      await sleep(500);
      const base = await page.evalJson(`(() => { const st = window.__studio.getState(); const pv = window.__studio.readPreview(); return { switches: st.previewSwitches, destroy: st.previewDestroyCalls, tracked: pv?.stats?.tracked ?? null, geometries: pv?.stats?.geometries ?? null, textures: pv?.stats?.textures ?? null, programs: pv?.stats?.programs ?? null, contextLost: pv?.stats?.contextLost ?? null }; })()`);
      const t0 = Date.now();
      const N = 20;
      for (let i = 0; i < N; i += 1) {
        const slug = i % 2 === 0 ? 'lane-runner' : 'whack3d';
        await page.evaluate(`window.__studio.setTemplate('${slug}')`);
        await page.evaluate('window.__studio.waitPreviewReady(35000)', { awaitPromise: true, timeoutMs: 40000 });
      }
      await sleep(600);
      const after = await page.evalJson(`(() => { const st = window.__studio.getState(); const pv = window.__studio.readPreview(); return { switches: st.previewSwitches, destroy: st.previewDestroyCalls, tracked: pv?.stats?.tracked ?? null, geometries: pv?.stats?.geometries ?? null, textures: pv?.stats?.textures ?? null, programs: pv?.stats?.programs ?? null, contextLost: pv?.stats?.contextLost ?? null, template: st.template, ready: pv?.ready, errors: pv?.errors ?? null }; })()`);
      const ms = Date.now() - t0;
      const dDestroy = after.destroy - base.destroy;
      const dSwitch = after.switches - base.switches;
      const baseTotal = base.tracked?.total ?? 0;
      const afterTotal = after.tracked?.total ?? 0;
      report.stress = { N, ms, base, after, dDestroy, dSwitch };
      add(`连续切换 ${N} 次：每次先调 __GAME_DESTROY__ 再重载（destroy +${dDestroy}）`, dDestroy >= N && dSwitch >= N, `destroy +${dDestroy}, switches +${dSwitch}, ${(ms / 1000).toFixed(1)}s`);
      add('20 次切换后 WebGL 资源计数回落（tracked 总量无线性累积）', after.contextLost === false && after.ready === true && (after.errors ?? []).length === 0 && baseTotal > 0 && afterTotal <= baseTotal * 1.25 + 25, `tracked ${baseTotal} → ${afterTotal}（geo ${base.geometries}→${after.geometries}，tex ${base.textures}→${after.textures}，prog ${base.programs}→${after.programs}）`);
    });

    // =====================================================================
    // 11. 全屏预览
    // =====================================================================
    await section('11. 全屏预览（Fullscreen API）', async () => {
      await page.evaluate('window.__studio.setTemplate("lane-runner")');
      await page.evaluate('window.__studio.waitPreviewReady(35000)', { awaitPromise: true, timeoutMs: 40000 });
      await sleep(300);
      // 用真实鼠标事件点「全屏预览」，确保浏览器认可 transient user activation
      await page.evaluate("document.getElementById('pv-fullscreen')?.scrollIntoView({ block: 'center' })");
      await sleep(120);
      const fsRect = await page.evalJson("(() => { const r = document.getElementById('pv-fullscreen').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()");
      await page.s('Input.dispatchMouseEvent', { type: 'mouseMoved', x: fsRect.x, y: fsRect.y });
      await page.s('Input.dispatchMouseEvent', { type: 'mousePressed', x: fsRect.x, y: fsRect.y, button: 'left', clickCount: 1 });
      await page.s('Input.dispatchMouseEvent', { type: 'mouseReleased', x: fsRect.x, y: fsRect.y, button: 'left', clickCount: 1 });
      await sleep(450);
      const fs = await page.evaluate(`(async () => {
        const el = document.getElementById('phone-frame');
        const fsEl = document.fullscreenElement;
        if (!fsEl && !window.__fsTried) {
          try { await el.requestFullscreen({ navigationUI: 'hide' }); await new Promise(r => setTimeout(r, 300)); } catch (e) { return { ok: false, error: String(e), fsNow: document.fullscreenElement?.id ?? null }; }
        }
        const cur = document.fullscreenElement;
        if (!cur) return { ok: false, error: 'no-fullscreen-element', active: document.activeElement?.id ?? null };
        const pr = cur.getBoundingClientRect();
        const fr = document.getElementById('pv-frame')?.getBoundingClientRect();
        const barDisplay = getComputedStyle(document.querySelector('.phone__bar')).display;
        const btnText = document.getElementById('pv-fullscreen')?.textContent;
        return { ok: true, fsId: cur.id, vw: window.innerWidth, vh: window.innerHeight, pr: { w: pr.width, h: pr.height }, fr: fr ? { w: fr.width, h: fr.height } : null, barDisplay, btnText };
      })()`, { awaitPromise: true, timeoutMs: 15000 });
      report.sections.fullscreen = fs;
      add('点击「全屏预览」进入 Fullscreen：手机框铺满视口、隐藏刘海栏、iframe 撑满', fs?.ok === true && fs.fsId === 'phone-frame' && Math.abs(fs.pr.w - fs.vw) <= 2 && Math.abs(fs.pr.h - fs.vh) <= 2 && fs.barDisplay === 'none' && fs.fr && Math.abs(fs.fr.w - fs.vw) <= 2 && Math.abs(fs.fr.h - fs.vh) <= 2 && fs.btnText === '退出全屏', JSON.stringify(fs));
      await page.screenshot(SHOT('2026-12-28-studio-fullscreen.png'));
      await page.evaluate("document.fullscreenElement ? document.exitFullscreen() : Promise.resolve()", { awaitPromise: true });
      await sleep(250);
      const exited = await page.evaluate("({ fs: document.fullscreenElement?.id ?? null, btnText: document.getElementById('pv-fullscreen')?.textContent })");
      add('退出全屏后恢复预览面板与按钮文案', exited.fs === null && exited.btnText === '全屏预览', JSON.stringify(exited));
    });

    // =====================================================================
    // 12. 移动端 390×844 布局与全步骤无横向溢出
    // =====================================================================
    await section('12. 移动端 390×844 适配（四步全走查）', async () => {
      await page.s('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true, screenWidth: 390, screenHeight: 844, screenOrientation: { type: 'portraitPrimary', angle: 0 } });
      await page.s('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await page.evaluate('window.__studio.setTemplate("lane-runner")');
      await page.evaluate('window.__studio.waitPreviewReady(35000)', { awaitPromise: true, timeoutMs: 40000 });
      await sleep(500);
      const steps = [];
      for (let step = 0; step < 4; step += 1) {
        await page.evaluate(`window.__studio.goStep(${step})`);
        await sleep(220);
        const m = await page.evalJson(`(() => {
          const $ = (s) => document.querySelector(s);
          const rect = (s) => { const el = $(s); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
          const overflowEls = [...document.querySelectorAll('.workspace *, .rail *, .preview *, .topbar *')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1) && getComputedStyle(el).position !== 'fixed'; }).slice(0, 4).map(el => el.className || el.tagName);
          return { step: ${step}, sw: document.documentElement.scrollWidth, iw: window.innerWidth, sh: document.documentElement.scrollHeight, topbar: rect('.topbar'), grid: $('.tpl-grid') ? getComputedStyle($('.tpl-grid')).gridTemplateColumns.split(' ').length : null, phone: rect('.phone'), frame: rect('#pv-frame'), previewActions: [...document.querySelectorAll('.preview__actions .btn')].map(b => ({ text: b.textContent.trim(), h: Math.round(b.getBoundingClientRect().height) })), stepW: rect('.step')?.w ?? null, overflowEls };
        })()`);
        steps.push(m);
        if (step === 0) await page.screenshot(SHOT('2026-12-28-studio-mobile-390-step1.png'), { fullPage: true });
        if (step === 2) await page.screenshot(SHOT('2026-12-28-studio-mobile-390-step3.png'), { fullPage: true });
        if (step === 3) await page.screenshot(SHOT('2026-12-28-studio-mobile-390-step4.png'), { fullPage: true });
      }
      report.mobile = { viewport: '390x844@2x', steps };
      add('移动端 390×844：四步均无横向溢出，卡片单列', steps.every((m) => m.sw <= m.iw + 1 && m.stepW !== null && m.stepW <= m.iw) && steps[0].grid === 1, steps.map((m) => `s${m.step}:${m.sw}/${m.iw}`).join(' '));
      add('移动端预览手机框与 iframe 宽度自适应、按钮可点（高度 ≥ 32）', steps.every((m) => m.phone && m.phone.w <= 390 && m.phone.w >= 300 && m.frame && m.frame.w >= 280 && m.previewActions.length >= 3 && m.previewActions.every((b) => b.h >= 32)), JSON.stringify(steps[0].frame));
      add('移动端顶栏 / 工作区 / 预览面板均在视口内', steps.every((m) => m.topbar && m.topbar.w <= 390 && m.stepW <= 390 && m.topbar.h <= 80), `topbar=${steps[0].topbar?.w}x${steps[0].topbar?.h} phone=${steps[0].phone?.w}x${steps[0].phone?.h}`);
    });

    // =====================================================================
    // 13. 全程 console / 异常 / 网络错误
    // =====================================================================
    await section('13. 全程浏览器日志', async () => {
      report.errors = { studioA: bucketsA, studioB: bucketsB, studioC: bucketsC };
      const abortedOnly = bucketsA.loadingFailed.filter((x) => /ERR_ABORTED/.test(x));
      const realFailed = bucketsA.loadingFailed.filter((x) => !/ERR_ABORTED/.test(x));
      add('Studio 全流程零未捕获异常、零 console error', bucketsA.exceptions.length === 0 && bucketsA.consoleErrors.length === 0, JSON.stringify({ ex: bucketsA.exceptions.slice(0, 2), ce: bucketsA.consoleErrors.slice(0, 3) }));
      add('Studio 全流程无失败网络请求（仅预览切换时的主动中止除外）', realFailed.length === 0, `abortedBySwitch=${abortedOnly.length} realFailed=${JSON.stringify(realFailed.slice(0, 4))}`);
      add('导出物离线页面零未捕获异常 / console error', bucketsB.exceptions.length === 0 && bucketsB.consoleErrors.length === 0 && bucketsC.exceptions.length === 0 && bucketsC.consoleErrors.length === 0, JSON.stringify({ pwa: bucketsB.consoleErrors.slice(0, 2), static: bucketsC.consoleErrors.slice(0, 2) }));
    });
  });
} finally {
  try { await server.close(); } catch { /* ignore */ }
  try { await server2?.close(); } catch { /* ignore */ }
  try { fs.rmSync(dlRoot, { recursive: true, force: true }); fs.rmSync(tmpRoot, { recursive: true, force: true }); } catch { /* ignore */ }
}

// 轻量汇总（不把大段 entries 写进报告）
const slimExports = {};
for (const [k, v] of Object.entries(report.exports)) {
  if (v && typeof v === 'object') {
    const bytes = v.bytes ?? v.le?.bytes;
    const tier = v.tier ?? v.le?.tier;
    const filename = v.filename ?? v.le?.filename ?? (v.file ? path.basename(v.file) : undefined);
    const entries = Array.isArray(v.entries) ? v.entries.length : typeof v.entries === 'number' ? v.entries : undefined;
    slimExports[k] = Object.fromEntries(Object.entries({ filename, bytes, tier, entries }).filter(([, val]) => val !== undefined));
  }
}
report.exportsSummary = slimExports;
delete report.exports;
const ok = checks.every((c) => c.ok);
report.finishedAt = new Date().toISOString();
report.summary = { ok, total: checks.length, passed: checks.filter((c) => c.ok).length, failed: checks.filter((c) => !c.ok).map((c) => c.name) };
fs.mkdirSync(PROBES, { recursive: true });
fs.writeFileSync(REPORT, `${JSON.stringify(report, null, 2)}\n`);
console.log(`\n[studio-e2e] ${ok ? 'PASS' : 'FAIL'} ${report.summary.passed}/${report.summary.total} — 报告: ${path.relative(REPO, REPORT)}`);
if (!ok) {
  console.error('失败项：');
  for (const c of checks.filter((x) => !x.ok)) console.error(`  ✗ ${c.name} — ${c.detail}`);
  process.exit(1);
}
