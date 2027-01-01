// SpecForge 工作台端到端冒烟：Vite preview（真实 /forge-assets 中间件）+ 无头 Edge（CDP）。
// 复用 engines/3d/scripts/studio-harness.mjs 的静态底座（findEdge / withEdge / openPage / unzip）。
// 用法：npm run workbench:build && npm run smoke:workbench
// 覆盖：143 模板库 → 2D 预览与改配置 → 阶段 C GameSpec 制作档案弹窗（2D / 3D）→ 2D 单文件 / PWA 导出
//       → 3D 旗舰 iframe 预览（白标运行时就绪）→ 3D 改配置重载 → 3D 单文件 / 静态站点包导出
//       → 搜索 / 校验 / 管线抽屉 → 阶段 D 素材工坊（按模板聚焦 / 筛选 / 分页 / 搜索 / 预览 / 复制署名 /
//       原文件下载校验 sha256 / 署名 .txt / 全库 ATTRIBUTION.md / 跳回来源模板 / 模板→素材工坊联动）
//       → 截图 + 报告。
// 产出：docs/probes/2026-12-31-workbench-smoke.json、docs/probes/2026-12-31-workbench-{2d,3d,gamespec,assets}.png
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import { withEdge, openPage, sleep, unzip } from '../engines/3d/scripts/studio-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..');
const DIST = path.join(REPO_ROOT, 'apps', 'workbench', 'dist');
const PROBES = path.join(REPO_ROOT, 'docs', 'probes');
const REPORT = process.env.SMOKE_REPORT ? path.resolve(process.env.SMOKE_REPORT) : path.join(PROBES, '2026-12-31-workbench-smoke.json');
const SHOT_2D = path.join(PROBES, '2026-12-31-workbench-2d.png');
const SHOT_2D_ASSETS = path.join(PROBES, '2026-12-31-workbench-2d-assets.png');
const SHOT_3D = path.join(PROBES, '2026-12-31-workbench-3d.png');
const SHOT_SPEC = path.join(PROBES, '2026-12-31-workbench-gamespec.png');
const SHOT_ASSETS = path.join(PROBES, '2026-12-31-workbench-assets.png');
const MB = 1024 * 1024;

/** 素材独立库目录（用于核对 GUI 的筛选计数、下载字节与 sha256）。 */
const AF = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'assetforge', 'catalog.json'), 'utf8'));
const LANE_SPEC = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'gamespec', '3d', 'lane-runner.json'), 'utf8'));
const AF_ATTR_MD = fs.readFileSync(path.join(REPO_ROOT, 'assetforge', 'ATTRIBUTION.md'));
const afCount = (fn) => AF.assets.filter(fn).length;
const sha256Hex = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const afQueryMatch = (a, q) =>
  [a.id, a.appTitle, a.app, a.typeLabel, a.kindLabel, a.originLabel, a.license, a.tool, a.model ?? '', ...a.aiModels.map((m) => m.name), a.prompt ?? '', a.note, a.workflow ?? '']
    .join(' ')
    .toLowerCase()
    .includes(q.toLowerCase());

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('[smoke-workbench] 缺少 apps/workbench/dist —— 先运行 npm run workbench:build');
  process.exit(2);
}

const checks = [];
const add = (name, ok, detail = '') => {
  checks.push({ name, ok: !!ok, detail: String(detail ?? '').slice(0, 600) });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ` — ${String(detail).slice(0, 200)}` : ''}`);
};

async function waitDownload(dir, filename, timeoutMs = 45000) {
  const t0 = Date.now();
  const file = path.join(dir, filename);
  while (Date.now() - t0 < timeoutMs) {
    const st = await fsp.stat(file).catch(() => null);
    if (st && st.isFile() && st.size > 0) {
      await sleep(300);
      const st2 = await fsp.stat(file).catch(() => null);
      if (st2 && st2.size === st.size) return file;
    }
    await sleep(150);
  }
  throw new Error(`下载超时：${filename}（目录内：${(await fsp.readdir(dir).catch(() => [])).join(', ') || '空'}）`);
}

/** 在工作台搜索框（素材工坊模式下为素材搜索）里输入关键词并等待 120ms 防抖。 */
async function setSearch(page, value) {
  await page.evaluate(`(() => {
    const el = document.querySelector('#search');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await sleep(320);
}

const report = { startedAt: new Date().toISOString(), checks: [], downloads: {}, console: {} };
let failed = 0;

// 默认：Vite preview + /forge-assets 中间件；传 SITE_URL=http://127.0.0.1:5198/ 可对任意静态站点（如 dist-site/）跑同一套 37 项冒烟。
let server = null;
let baseUrl = process.env.SITE_URL || '';
if (!baseUrl) {
  server = await preview({
    configFile: path.join(REPO_ROOT, 'apps', 'workbench', 'vite.config.ts'),
    preview: { host: '127.0.0.1', port: 5188, strictPort: false, open: false },
  });
  baseUrl = server.resolvedUrls?.local?.[0] ?? 'http://127.0.0.1:5188/';
}
console.log(`[smoke-workbench] base url: ${baseUrl}`);

try {
  await withEdge('forge-wb-smoke-', async ({ conn, browser }) => {
    report.browser = browser;
    const dlDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'forge-wb-dl-'));
    await conn.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dlDir, eventsEnabled: true });
    const buckets = { exceptions: [], consoleErrors: [], loadingFailed: [] };
    const page = await openPage(conn, 'about:blank', { width: 1440, height: 900, deviceScaleFactor: 1, buckets });

    await page.goto(baseUrl);
    await page.waitFor("document.body.dataset.ready === '1' && document.body.dataset.catalogCount === '203'", 25000, 'workbench ready');
    const boot = await page.evalJson(`(() => ({
      title: document.title,
      cards: document.querySelectorAll('#template-list .tpl-card').length,
      libraryCount: document.querySelector('#library-count')?.textContent,
      kindTabs: Array.from(document.querySelectorAll('.kind-tab')).map((b) => b.textContent.replace(/\\s+/g, ' ').trim()),
      primaryChips: Array.from(document.querySelectorAll('#primary-filter .primary-chip')).map((b) => b.textContent.replace(/\\s+/g, ' ').trim()),
      activeKind: document.querySelector('.kind-tab.is-active')?.dataset.kind,
      selected: document.body.dataset.selectedId,
      inspectorId: document.querySelector('.insp-id')?.textContent,
      devices: document.querySelectorAll('[data-device-mode]').length,
    }))()`);
    add('工作台启动：标题 + 203 模板库（游戏 143 / 应用 60）+ 顶部游戏/应用一级标签 + 左侧 全部/2D/3D 筛选 + 默认选中 2d:2048', boot.cards === 143 && boot.libraryCount.startsWith('143 / 143') && boot.kindTabs.length === 2 && boot.kindTabs[0].includes('143') && boot.kindTabs[1].includes('60') && boot.primaryChips.length === 3 && boot.primaryChips[0].includes('143') && boot.primaryChips[1].includes('123') && boot.primaryChips[2].includes('20') && boot.activeKind === 'games' && boot.selected === '2d:2048' && boot.inspectorId === '2d:2048', `${boot.title} | ${boot.kindTabs.join(' / ')} | ${boot.primaryChips.join(' / ')}`);

    // 阶段 C：GameSpec 制作档案（2D 2d:2048）——异步读取 + 弹窗全览
    await page.waitFor("document.body.dataset.specState === 'ready' && Number(document.body.dataset.specNodes) >= 6", 15000, '2D GameSpec ready');
    const spec2dBefore = await page.evalJson(`(() => ({ hidden: document.querySelector('#spec-modal').hidden, inspectorHint: document.querySelector('#spec-block').innerText.replace(/\\s+/g, ' ').trim().slice(0, 160), btn: !!document.querySelector('[data-testid="open-gamespec"]') }))()`);
    await page.evaluate("document.querySelector('[data-testid=\"open-gamespec\"]').click(); true");
    await page.waitFor("document.body.dataset.specModal === 'open' && document.querySelectorAll('#spec-modal .spec-node').length > 0", 5000, '2D 制作档案弹窗');
    const spec2dView = await page.evalJson(`(() => ({
      nodes: document.querySelectorAll('#spec-modal .spec-node').length,
      gates: document.querySelectorAll('#spec-modal .spec-gate').length,
      gatePass: document.querySelectorAll('#spec-modal .spec-gate--pass').length,
      gateUnknown: document.querySelectorAll('#spec-modal .spec-gate--unknown').length,
      stages: document.querySelectorAll('#spec-modal .spec-stage').length,
      stats: Array.from(document.querySelectorAll('#spec-modal .spec-stat')).map((s) => s.textContent.replace(/\\s+/g, ' ').trim()),
      sources: document.querySelectorAll('#spec-modal .spec-sources li').length,
      unverified: document.querySelectorAll('#spec-modal .spec-unverified li').length,
      title: document.querySelector('#spec-head h2')?.textContent?.replace(/\\s+/g, ' ').trim(),
      missingNode: document.querySelectorAll('#spec-modal .spec-node--missing').length,
    }))()`);
    await page.screenshot(SHOT_SPEC);
    add(
      '阶段 C 制作档案：2D 2d:2048 弹窗展示 8 节点（全 verified，含 AI 主视觉 + L2 底纹 + 跨引擎复用 BGM）/ 3 门禁 / 4 条未验证声明 / 10 个事实源',
      spec2dBefore.hidden === true && spec2dBefore.btn === true && spec2dView.nodes === 8 && spec2dView.gates === 3 && spec2dView.gatePass === 2 && spec2dView.gateUnknown === 1 && spec2dView.stages >= 5 && spec2dView.sources === 10 && spec2dView.unverified === 4 && spec2dView.missingNode === 0 && spec2dView.stats.length >= 5,
      `${spec2dView.title} | 节点 ${spec2dView.nodes}（缺 ${spec2dView.missingNode}）· 门禁 ${spec2dView.gates}（pass ${spec2dView.gatePass} / unknown ${spec2dView.gateUnknown}）· 来源 ${spec2dView.sources} · 未验证 ${spec2dView.unverified}`,
    );
    await page.evaluate("document.querySelector('#spec-close').click(); true");
    const spec2dClosed = await page.evalJson(`(() => ({ hidden: document.querySelector('#spec-modal').hidden, state: document.body.dataset.specModal }))()`);
    add('阶段 C 制作档案：点关闭按钮收起弹窗回到工作台', spec2dClosed.hidden === true && spec2dClosed.state === 'closed', `specModal=${spec2dClosed.state}`);

    await page.waitFor("document.body.dataset.previewState === 'ready' && (document.querySelector('#preview-frame').srcdoc || '').includes('data-theme=\"cream\"')", 15000, '2D 预览就绪');
    const pv2d = await page.evalJson(`(() => {
      const f = document.querySelector('#preview-frame');
      const s = f.srcdoc || '';
      return {
        len: s.length,
        status: document.querySelector('#preview-status').textContent,
        seq: document.body.dataset.previewSeq,
        keyart: s.includes('id="sf-keyart"') && s.includes('data:image/webp;base64,') && s.includes('SpecForge Asset Forge'),
        bgm: s.includes('id="sf-bgm"') && s.includes('data:audio/mpeg;base64,') && s.includes('3d:match3-3d:bgm-candy') && s.includes('id="sf-bgm-ctl"'),
        keyartThumb: !!document.querySelector('#template-list .tpl-art--keyart img'),
        keyartCards: document.querySelectorAll('#template-list .tpl-art--keyart img').length,
        tiers: document.querySelectorAll('#asset-tier-block [data-asset-mode]').length,
        activeTier: document.querySelector('[data-asset-mode].is-active')?.dataset.assetMode,
        themePreviews: document.querySelectorAll('#f-theme .swatch-preview').length,
      };
    })()`);
    add('2D 2d:2048 预览就绪（srcdoc 同源单文件，奶油皮肤，内联 AI 主视觉 + 跨引擎复用 BGM + 署名；模板库缩略图 123 张主视觉；素材档位 4 卡）', pv2d.len > 500000 && pv2d.keyart === true && pv2d.bgm === true && pv2d.keyartCards === 123 && pv2d.tiers === 4 && pv2d.activeTier === 'standard' && pv2d.themePreviews === 6, `${(pv2d.len / 1024).toFixed(1)}KB | ${pv2d.status} | 图 ${pv2d.keyartCards} · 皮肤预览 ${pv2d.themePreviews} · 档位 ${pv2d.tiers}`);

    // 2D：改皮肤 + 改名称 + 改玩法选项 → 预览重出
    const seqBefore = Number(pv2d.seq);
    await page.evaluate(`(() => {
      document.querySelector('.swatch[data-theme-id="midnight"]').click();
      document.querySelector('[data-opt-key="size"][data-opt-value="5"]').click();
      const el = document.querySelector('#f-name');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, 'SpecForge 2048');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await page.waitFor(`Number(document.body.dataset.previewSeq) >= ${seqBefore + 1} && document.body.dataset.previewState === 'ready' && (document.querySelector('#preview-frame').srcdoc || '').includes('data-theme="midnight"') && (document.querySelector('#preview-frame').srcdoc || '').includes('SpecForge 2048')`, 15000, '2D 改配置后预览刷新');
    const pv2dAfter = await page.evalJson(`(() => { const s = document.querySelector('#preview-frame').srcdoc || ''; return { seq: document.body.dataset.previewSeq, size5: s.includes('"size":5'), lenName: document.querySelector('#len-name')?.textContent, validationHidden: document.querySelector('#validation')?.hidden }; })()`);
    add('2D 改皮肤（午夜）+ 改名称 + 改 5×5：预览重出且校验通过', pv2dAfter.size5 === true && pv2dAfter.lenName === '14/20' && pv2dAfter.validationHidden === true, `seq=${pv2dAfter.seq}`);

    // 2D 素材档位四档：rich → light → none → standard（图片化卡片点选，预览同步重出）
    const tierSizes = {};
    for (const mode of ['rich', 'light', 'none', 'standard']) {
      const seq = await page.evalJson('Number(document.body.dataset.previewSeq)');
      await page.evaluate(`document.querySelector('[data-asset-mode="${mode}"]').click(); true`);
      await page.waitFor(`Number(document.body.dataset.previewSeq) > ${seq} && document.body.dataset.previewState === 'ready' && document.body.dataset.activeAssetMode === '${mode}' && (() => { const s = document.querySelector('#preview-frame').srcdoc || ''; return ${mode === 'rich'} ? s.includes('"mode":"rich"') && s.includes('id="sf-bgm"') && (s.match(/data:image\\/webp;base64,/g) || []).length === 2 && s.includes('2d:2048:texture') : ${mode === 'standard'} ? s.includes('"mode":"standard"') && s.includes('id="sf-bgm"') && (s.match(/data:image\\/webp;base64,/g) || []).length === 1 : ${mode === 'light'} ? s.includes('"mode":"light"') && s.includes('id="sf-keyart"') && !s.includes('id="sf-bgm"') : !s.includes('id="sf-keyart"') && !s.includes('id="sf-bgm"') && !s.includes('"assets":'); })()`, 15000, `2D 素材档位 ${mode}`);
      tierSizes[mode] = await page.evalJson("(document.querySelector('#preview-frame').srcdoc || '').length");
    }
    report.downloads.tierPreviewChars = tierSizes;
    add('2D 素材档位四档切换：rich（主视觉+L2底纹+BGM）> standard（主视觉+BGM）> light（256 主视觉）> none（纯程序化），预览逐档重出', tierSizes.rich > tierSizes.standard && tierSizes.standard > tierSizes.light * 2 && tierSizes.light > tierSizes.none && tierSizes.light < 1_500_000 && tierSizes.none < 800_000, `rich ${(tierSizes.rich / 1024).toFixed(0)}KB / standard ${(tierSizes.standard / 1024).toFixed(0)}KB / light ${(tierSizes.light / 1024).toFixed(0)}KB / none ${(tierSizes.none / 1024).toFixed(0)}KB`);
    await page.screenshot(SHOT_2D);

    // 2D：导出单文件（真实下载落盘）
    await page.evaluate("document.querySelector('[data-export=\"single\"]').click(); true");
    await page.waitFor("document.body.dataset.exportState === 'done' && document.body.dataset.exportForm === 'single'", 20000, '2D 单文件导出');
    const ex2d = await page.evalJson(`(() => ({ file: document.body.dataset.exportFile, bytes: Number(document.body.dataset.exportBytes), tier: document.body.dataset.exportTier }))()`);
    const f2d = await waitDownload(dlDir, ex2d.file);
    const buf2d = await fsp.readFile(f2d);
    const txt2d = buf2d.toString('utf8');
    report.downloads['2d-single'] = { file: ex2d.file, bytes: buf2d.length, tier: ex2d.tier };
    add('2D 单文件导出（standard 档）：下载落盘、体积一致、含午夜皮肤 / AI 主视觉 / 跨引擎 BGM / 署名', buf2d.length === ex2d.bytes && txt2d.includes('window.__GAME_CONFIG__') && txt2d.includes('data-theme="midnight"') && txt2d.includes('SpecForge 2048') && buf2d.length > 2 * MB && buf2d.length < 4.5 * MB && txt2d.includes('id="sf-keyart"') && txt2d.includes('SpecForge Asset Forge') && txt2d.includes('id="sf-bgm"') && txt2d.includes('3d:match3-3d:bgm-candy') && txt2d.includes('ACE-Step 1.5 XL Turbo'), `${ex2d.file} ${(buf2d.length / 1024).toFixed(1)}KB tier=${ex2d.tier}`);

    // 2D：PWA 套件（canvas 图标在真实浏览器里渲染）
    await page.evaluate("document.querySelector('[data-export=\"pwa\"]').click(); true");
    await page.waitFor("document.body.dataset.exportState === 'done' && document.body.dataset.exportForm === 'pwa'", 20000, '2D PWA 导出');
    const ex2dPwa = await page.evalJson(`(() => ({ file: document.body.dataset.exportFile, bytes: Number(document.body.dataset.exportBytes) }))()`);
    const f2dPwa = await waitDownload(dlDir, ex2dPwa.file);
    const zip2d = unzip(await fsp.readFile(f2dPwa));
    report.downloads['2d-pwa'] = { file: ex2dPwa.file, bytes: (await fsp.stat(f2dPwa)).size };
    add('2D PWA 套件导出：ZIP 含 index/manifest/sw/双图标 + assets/ 外置素材（主视觉+BGM，原样字节）+ README 署名；SW 预缓存 assets/；index 用相对路径引用', ['index.html', 'manifest.webmanifest', 'sw.js', 'icon-192.png', 'icon-512.png', 'assets/keyart.webp', 'assets/bgm.mp3', 'README.txt'].every((n) => zip2d.has(n)) && zip2d.get('icon-512.png').size > 500 && (() => { const h = zip2d.get('index.html').data.toString('utf8'); const sw = zip2d.get('sw.js').data.toString('utf8'); const rd = zip2d.get('README.txt').data.toString('utf8'); return h.includes('assets/keyart.webp') && h.includes('assets/bgm.mp3') && !h.includes('data:audio/mpeg;base64,') && sw.includes("'./assets/keyart.webp'") && sw.includes("'./assets/bgm.mp3'") && rd.includes('CC BY 4.0') && rd.includes('SpecForge Contributors'); })() && zip2d.get('assets/bgm.mp3').size > 100000, `${ex2dPwa.file} ${(ex2dPwa.bytes / 1024).toFixed(0)}KB 图标512=${zip2d.get('icon-512.png')?.size}B 外置BGM=${zip2d.get('assets/bgm.mp3')?.size}B`);

    // 阶段 D / 2D 全面 AI 化：2D 模板 inspector → 素材工坊（1 件 L0 主视觉）→ 跳回 2D 模板
    await page.waitFor("!!document.querySelector('#inspector [data-open-assets-app=\"2048\"]')", 5000, '2D 模板 inspector 的素材入口');
    await page.evaluate("document.querySelector('#inspector [data-open-assets-app=\"2048\"]').click(); true");
    await page.waitFor("document.body.dataset.mode === 'assets' && document.body.dataset.afApp === '2048' && document.body.dataset.afFiltered === '3' && document.body.dataset.afSelected === '2d:2048:keyart'", 10000, '2D 模板跳入素材工坊');
    const af2d = await page.evalJson(`(() => ({
      app: document.querySelector('#af-app-select').value,
      grid: document.querySelectorAll('#af-grid .af-card').length,
      gridIds: Array.from(document.querySelectorAll('#af-grid .af-card')).map((c) => c.dataset.assetId),
      count: document.querySelector('#af-count').textContent,
      selected: document.body.dataset.afSelected,
      badge: document.querySelector('#af-inspector .af-head-pills .af-lic')?.textContent,
      eng: document.querySelector('#af-inspector .af-head-pills .engine-pill')?.textContent,
      img: document.querySelector('#af-inspector .af-preview img')?.getAttribute('src'),
      tokens: Array.from(document.querySelectorAll('#af-inspector .af-token')).map((t) => t.textContent.replace(/\\s+/g, ' ').trim()),
      attrib: document.querySelector('#af-attribution')?.value,
      openTemplate: document.querySelector('#af-inspector [data-open-template]')?.dataset.openTemplate,
      openLabel: document.querySelector('#af-inspector [data-open-template]')?.textContent,
      sourceLabel: document.querySelector('#af-inspector')?.innerText.includes('2D · 数字合并'),
    }))()`);
    await page.screenshot(SHOT_2D_ASSETS);
    add(
      '阶段 D 2D 素材：从 2D 模板 inspector 跳入素材工坊 → 聚焦 2048 的 3 件素材（2d:2048:keyart 主视觉 + 2d:2048:texture L2 底纹 + 复用 3d:match3-3d:bgm-candy BGM）→ 自动选中主视觉并显示图片 / CC BY 4.0 / 3 个上游模型 / 署名 / 可跳回 2D 模板',
      af2d.app === '2048' && af2d.grid === 3 && af2d.gridIds.includes('2d:2048:keyart') && af2d.gridIds.includes('2d:2048:texture') && af2d.gridIds.includes('3d:match3-3d:bgm-candy') && af2d.count.startsWith('3 / ') && af2d.selected === '2d:2048:keyart' && af2d.badge.includes('CC BY 4.0') && af2d.badge.includes('需署名') && af2d.eng === '2D' && (af2d.img || '').includes('/forge-assets/assetforge/file/2d/2048/keyart.webp') && af2d.tokens.length === 3 && af2d.tokens.every((x) => x.includes('Apache-2.0')) && af2d.attrib.includes('CC BY 4.0') && af2d.attrib.includes('2d:2048:keyart') && af2d.openTemplate === '2d:2048' && af2d.openLabel.includes('2D 模板'),
      `${af2d.selected} | ${af2d.badge} | 模型 ${af2d.tokens.length} | 网格 ${af2d.gridIds.join(', ')} | ${af2d.count}`,
    );
    // 2D 模板的复用 BGM 详情：可试听、署名含 3D 来源、引用方同时列出 3D 原模板与 2D 复用模板
    await page.evaluate("document.querySelector('#af-grid .af-card[data-asset-id=\"3d:match3-3d:bgm-candy\"]').click(); true");
    await page.waitFor("document.body.dataset.afSelected === '3d:match3-3d:bgm-candy'", 3000, '选中 2D 复用的 BGM');
    const afBgm = await page.evalJson(`(() => ({
      audio: document.querySelector('#af-inspector .af-preview--audio audio')?.getAttribute('src'),
      badge: document.querySelector('#af-inspector .af-head-pills .af-lic')?.textContent,
      tokens: document.querySelectorAll('#af-inspector .af-token').length,
      text: document.querySelector('#af-inspector')?.innerText,
      openTemplate: document.querySelector('#af-inspector [data-open-template]')?.dataset.openTemplate,
      loopHref: document.querySelector('#af-inspector [data-testid="af-download-loop2d"]')?.getAttribute('href'),
      loopText: document.querySelector('#af-inspector [data-testid="af-download-loop2d"]')?.innerText,
      loopFact: [...document.querySelectorAll('#af-inspector .af-facts .fact')].some((f) => f.innerText.includes('2D 循环母带') && f.innerText.includes('等功率交叠')),
    }))()`);
    add('阶段 D 2D 复用 BGM：素材工坊可试听 3d:match3-3d:bgm-candy → 引用方同时列出 3d:match3-3d 与 2d:2048 / ACE-Step 4 模型 / CC BY 4.0 需署名 / 可下载 2D 无缝循环母带', (afBgm.audio || '').includes('/assets/audio/bgm/bgm-candy.mp3') && afBgm.badge.includes('CC BY 4.0') && afBgm.badge.includes('需署名') && afBgm.tokens === 4 && afBgm.text.includes('2d:2048') && afBgm.text.includes('3d:match3-3d') && afBgm.text.includes('跨引擎复用') && (afBgm.loopHref || '').includes('/forge-assets/assetforge/file/2d/bgm-loops/') && (afBgm.loopText || '').includes('2D 循环母带') && afBgm.loopFact === true, `${afBgm.badge} | 模型 ${afBgm.tokens} | 打开 ${afBgm.openTemplate} | 母带 ${afBgm.loopHref}`);
    await page.evaluate("document.querySelector('#af-grid .af-card[data-asset-id=\"2d:2048:keyart\"]').click(); true");
    await page.waitFor("document.body.dataset.afSelected === '2d:2048:keyart'", 3000, '回到主视觉详情');
    await page.evaluate("document.querySelector('#af-inspector [data-open-template]').click(); true");
    await page.waitFor("document.body.dataset.mode === 'workbench' && document.body.dataset.selectedId === '2d:2048' && document.querySelector('#workbench-workspace').hidden === false", 8000, '素材工坊跳回 2D 模板');

    // 切 3D：筛选 + 选择 lane-runner + iframe 预览（白标运行时 ready）
    await page.evaluate("document.querySelector('.kind-tab[data-kind=\"games\"]').click(); document.querySelector('#primary-filter [data-runtime=\"3d\"]').click(); true");
    await sleep(250);
    const filter3d = await page.evalJson(`(() => ({ cards: document.querySelectorAll('#template-list .tpl-card').length, chips: document.querySelectorAll('#category-bar .cat-chip').length, count: document.querySelector('#library-count').textContent, rt: document.body.dataset.runtimeFilter, prim: Array.from(document.querySelectorAll('#primary-filter .primary-chip')).map((b) => b.textContent.replace(/\\s+/g, ' ').trim()) }))()`);
    add('3D 筛选：20 个旗舰 + 16 题材分类 chip', filter3d.cards === 20 && filter3d.chips === 17, `${filter3d.count} chips=${filter3d.chips} rt=${filter3d.rt} prim=${(filter3d.prim || []).join(' / ')}`);
    await page.evaluate("document.querySelector('[data-entry-id=\"3d:lane-runner\"]').click(); true");
    await page.waitFor("document.body.dataset.selectedId === '3d:lane-runner' && (document.querySelector('#preview-frame').src || '').includes('/forge-assets/3d/games/lane-runner/index.html?preview=1')", 15000, '3D 预览发起');
    await page.waitFor("(() => { const w = document.querySelector('#preview-frame')?.contentWindow; return !!(w && w.__laneRunner && w.__laneRunner.ready === true); })()", 60000, '3D 白标运行时 ready');
    const pv3d = await page.evalJson(`(() => {
      const f = document.querySelector('#preview-frame');
      const w = f.contentWindow;
      const wl = w.__laneRunner.whitelabel ? w.__laneRunner.whitelabel() : null;
      return { state: document.body.dataset.previewState, src: f.src, title: w.document.title, hookReady: w.__laneRunner.ready === true, wlTemplate: wl?.template ?? null, wlActive: wl?.active ?? null, status: document.querySelector('#preview-status').textContent };
    })()`);
    add('3D 3d:lane-runner iframe 预览就绪：白标运行时 ready + 模板 lane-runner', pv3d.hookReady === true && pv3d.wlTemplate === 'lane-runner' && pv3d.wlActive === true && pv3d.state === 'ready', `${pv3d.title} | ${pv3d.status}`);

    // 阶段 C：3D GameSpec 制作档案（lane-runner：20 节点 / 6 门禁含 1 项未回放 / 7 个上游模型 / 4 条未验证声明）
    await page.waitFor("document.body.dataset.specState === 'ready' && Number(document.body.dataset.specNodes) === 20", 15000, '3D GameSpec ready');
    await page.evaluate("document.querySelector('[data-testid=\"open-gamespec\"]').click(); true");
    await page.waitFor("document.body.dataset.specModal === 'open' && document.querySelectorAll('#spec-modal .spec-node').length === 20", 5000, '3D 制作档案弹窗');
    const spec3dView = await page.evalJson(`(() => { const m = document.querySelector('#spec-modal'); return {
      nodes: m.querySelectorAll('.spec-node').length,
      verified: m.querySelectorAll('.spec-node--verified').length,
      missing: m.querySelectorAll('.spec-node--missing').length,
      gates: m.querySelectorAll('.spec-gate').length,
      gateFail: m.querySelectorAll('.spec-gate--fail').length,
      gateUnknown: m.querySelectorAll('.spec-gate--unknown').length,
      models: m.querySelectorAll('.spec-models li').length,
      unverified: m.querySelectorAll('.spec-unverified li').length,
      sources: m.querySelectorAll('.spec-sources li').length,
      metaItems: m.querySelectorAll('.spec-node-meta span').length,
      stats: Array.from(m.querySelectorAll('.spec-stat')).map((s) => s.textContent.replace(/\\s+/g, ' ').trim()).join(' | '),
      bodyLen: m.querySelector('#spec-body').innerText.length,
    }; })()`);
    add(
      `阶段 C 制作档案：3D lane-runner 弹窗含 20 节点（全 verified，含四槽位过场视频）/ ${LANE_SPEC.gates.length} 门禁（全过或未回放）/ 12 模型 / 4 条未验证声明`,
      spec3dView.nodes === 20 && spec3dView.verified === 20 && spec3dView.missing === 0 && spec3dView.gates === LANE_SPEC.gates.length && spec3dView.gateFail === 0 && spec3dView.gateUnknown === 1 && spec3dView.models === 12 && spec3dView.unverified === 4 && spec3dView.sources === LANE_SPEC.sources.length && spec3dView.metaItems >= 20 && spec3dView.bodyLen > 3000,
      `节点 ${spec3dView.nodes}（verified ${spec3dView.verified} / missing ${spec3dView.missing}）· 门禁 ${spec3dView.gates}（unknown ${spec3dView.gateUnknown}）· 模型 ${spec3dView.models} · 未验证 ${spec3dView.unverified} · 来源 ${spec3dView.sources} | ${spec3dView.stats}`,
    );
    await page.evaluate("document.querySelector('#spec-close').click(); true");
    await page.waitFor("document.body.dataset.specModal === 'closed' && document.querySelector('#spec-modal').hidden === true", 3000, '3D 制作档案弹窗关闭');

    // 3D：改配置（名称 + 霓虹调色 + 狂飙难度）→ 重载预览 → 白标运行时应用新品牌
    const srcBefore = pv3d.src;
    await page.evaluate(`(() => {
      document.querySelector('[data-stylepack="neon"]').click();
      document.querySelector('[data-opt-key="difficulty"][data-opt-value="intense"]').click();
      const el = document.querySelector('#f-name');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '午夜霓虹赛道');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await page.waitFor(`(() => { const f = document.querySelector('#preview-frame'); const w = f.contentWindow; return f.src !== ${JSON.stringify(srcBefore)} && document.body.dataset.previewState === 'ready' && !!(w && w.__laneRunner && w.__laneRunner.ready === true) && w.document.title.includes('午夜霓虹赛道'); })()`, 45000, '3D 改配置后重载');
    const pv3dAfter = await page.evalJson(`(() => { const f = document.querySelector('#preview-frame'); const w = f.contentWindow; return { title: w.document.title, stamp: /stamp=(\\d+)/.exec(f.src)?.[1], activePack: document.querySelector('[data-stylepack].is-active')?.dataset.stylepack, activeDiff: document.querySelector('[data-opt-key="difficulty"].is-active')?.dataset.optValue }; })()`);
    add('3D 改名称 + 霓虹调色 + 狂飙难度：预览重载并应用新品牌', pv3dAfter.title.includes('午夜霓虹赛道') && pv3dAfter.activePack === 'neon' && pv3dAfter.activeDiff === 'intense', pv3dAfter.title);
    await page.screenshot(SHOT_3D);

    // 3D：导出单文件
    await page.evaluate("document.querySelector('[data-export=\"single\"]').click(); true");
    await page.waitFor("document.body.dataset.exportState === 'done' && document.body.dataset.exportForm === 'single'", 60000, '3D 单文件导出');
    const ex3d = await page.evalJson(`(() => ({ file: document.body.dataset.exportFile, bytes: Number(document.body.dataset.exportBytes), tier: document.body.dataset.exportTier }))()`);
    const f3d = await waitDownload(dlDir, ex3d.file, 60000);
    const buf3d = await fsp.readFile(f3d);
    const txt3d = buf3d.toString('utf8');
    report.downloads['3d-single'] = { file: ex3d.file, bytes: buf3d.length, tier: ex3d.tier };
    add('3D 单文件导出：下载落盘、含单文件 shim 与新品牌名、体积 ≤20MB', buf3d.length === ex3d.bytes && txt3d.includes('window.__G3D_SINGLE_FILE__') && txt3d.includes('午夜霓虹赛道') && buf3d.length < 20 * MB && ex3d.tier !== 'fail', `${ex3d.file} ${(buf3d.length / MB).toFixed(2)}MB tier=${ex3d.tier}`);

    // 3D：导出静态站点包（unzip 校验）
    await page.evaluate("document.querySelector('[data-export=\"static\"]').click(); true");
    await page.waitFor("document.body.dataset.exportState === 'done' && document.body.dataset.exportForm === 'static'", 60000, '3D 静态站点包导出');
    const ex3dz = await page.evalJson(`(() => ({ file: document.body.dataset.exportFile, bytes: Number(document.body.dataset.exportBytes), tier: document.body.dataset.exportTier }))()`);
    const f3dz = await waitDownload(dlDir, ex3dz.file, 60000);
    const zip3d = unzip(await fsp.readFile(f3dz));
    report.downloads['3d-static'] = { file: ex3dz.file, bytes: (await fsp.stat(f3dz)).size, files: zip3d.size };
    add('3D 静态站点包：ZIP 含 index/manifest/licenses/game-config 且无 sw.js，标题含新品牌名', zip3d.has('index.html') && zip3d.has('manifest.webmanifest') && zip3d.has('licenses.html') && zip3d.has('licenses.json') && zip3d.has('game-config.js') && !zip3d.has('sw.js') && zip3d.get('index.html').data.toString('utf8').includes('午夜霓虹赛道'), `${ex3dz.file} ${zip3d.size} 文件 ${((await fsp.stat(f3dz)).size / MB).toFixed(2)}MB`);

    // 搜索 + 收藏 + 校验拦截
    await page.evaluate(`(() => {
      const el = document.querySelector('#search');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, 'lane');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    })()`);
    await sleep(350);
    const search = await page.evalJson(`(() => ({ count: document.querySelector('#library-count').textContent, ids: Array.from(document.querySelectorAll('.tpl-card')).map((c) => c.dataset.entryId) }))()`);
    add('搜索 lane：命中 3 个模板且包含 3d:lane-runner', search.ids.length === 3 && search.ids.includes('3d:lane-runner'), search.ids.join(','));
    await page.evaluate(`(() => {
      const setVal = (sel, v) => { const el = document.querySelector(sel); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
      setVal('#search', '');
      setVal('#f-name', '');
      return true;
    })()`);
    await sleep(300);
    const invalid = await page.evalJson(`(() => ({ hidden: document.querySelector('#validation').hidden, text: document.querySelector('#validation').innerText, disabled: Array.from(document.querySelectorAll('[data-export]')).map((b) => b.disabled) }))()`);
    add('清空名称：校验拦截并禁用 3 个导出按钮', invalid.hidden === false && invalid.text.includes('游戏名称不能为空') && invalid.disabled.length === 3 && invalid.disabled.every(Boolean), invalid.text.replace(/\n/g, ' '));

    // 管线抽屉
    const drawer = await page.evalJson(`(() => { document.querySelector('#drawer-toggle').click(); return { open: !document.querySelector('#drawer-body').hidden, events: document.querySelectorAll('#pipeline-events .ev').length, facts: Array.from(document.querySelectorAll('.facts .fact')).map((f) => f.innerText.replace(/\\n/g, ': ')).slice(0, 3) }; })()`);
    add('生成管线抽屉：展开后展示本次会话事件与模板事实', drawer.open === true && drawer.events >= 6 && drawer.facts.length >= 3, `${drawer.events} 条事件 | ${drawer.facts[0]}`);

    // -----------------------------------------------------------------------
    // 阶段 D：素材工坊（Asset Forge）——模板抽屉 → 按来源模板聚焦
    // -----------------------------------------------------------------------
    const laneCount = AF.apps['lane-runner'].assets;
    await page.evaluate("document.querySelector('#drawer-body [data-open-assets-app=\"lane-runner\"]').click(); true");
    await page.waitFor(`document.body.dataset.mode === 'assets' && document.body.dataset.afState === 'ready' && document.body.dataset.afFiltered === '${laneCount}'`, 15000, '素材工坊聚焦 lane-runner');
    const afOpen = await page.evalJson(`(() => ({
      mode: document.body.dataset.mode,
      count: document.querySelector('#af-count').textContent,
      badge: document.querySelector('#mode-assets-count').textContent,
      cards: document.querySelectorAll('#af-grid .af-card').length,
      shown: document.querySelector('#af-grid').dataset.shown,
      app: document.querySelector('#af-app-select').value,
      appFilter: document.body.dataset.afApp,
      selected: document.body.dataset.afSelected,
      activeCards: document.querySelectorAll('#af-grid .af-card.is-active').length,
      inspectorTitle: document.querySelector('#af-inspector .insp-head h2')?.textContent,
      attrib: document.querySelector('#af-attribution')?.value,
      downloadHref: document.querySelector('[data-testid="af-download"]')?.getAttribute('href'),
      workbenchHidden: document.querySelector('#workbench-workspace').hidden,
      assetsHidden: document.querySelector('#assets-workspace').hidden,
      drawerHidden: document.querySelector('#drawer').hidden,
      engineTabsHidden: document.querySelector('.kind-tabs').hidden,
      modeTabActive: document.querySelector('.mode-tab.is-active')?.dataset.mode,
    }))()`);
    const afFirst = AF.assets.find((a) => a.id === afOpen.selected);
    const laneShown = Math.min(36, laneCount);
    add(
      `阶段 D 素材工坊：从模板抽屉跳入 → 聚焦 lane-runner ${laneCount} 件素材（首屏 ${laneShown} 件 + 剩余分页）并自动选中首件（原文件链接 + 署名文本）`,
      afOpen.mode === 'assets' && afOpen.app === 'lane-runner' && afOpen.appFilter === 'lane-runner' && afOpen.cards === laneShown && afOpen.shown === String(laneShown) && afOpen.activeCards === 1 && afOpen.inspectorTitle === afFirst?.title && afOpen.attrib === afFirst?.attribution && afOpen.downloadHref === afFirst?.url && afOpen.workbenchHidden === true && afOpen.assetsHidden === false && afOpen.drawerHidden === true && afOpen.engineTabsHidden === true && afOpen.modeTabActive === 'assets' && afOpen.badge === AF.counts.published.toLocaleString('en-US') && afOpen.count.startsWith(`${laneCount} / ${AF.counts.published.toLocaleString('en-US')}`),
      `${afOpen.count} | 徽标 ${afOpen.badge} | 首屏 ${afOpen.cards}/${afOpen.shown} | 选中 ${afOpen.selected} | ${afOpen.inspectorTitle}`,
    );

    // 取消模板筛选 → 全库 → 图片 / CC BY / AI 叠加筛选 → 分页加载更多
    await page.evaluate(`(() => { const sel = document.querySelector('#af-app-select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(sel, 'all'); sel.dispatchEvent(new Event('change', { bubbles: true })); return sel.value; })()`);
    await page.waitFor(`document.body.dataset.afFiltered === '${AF.counts.published}' && document.body.dataset.afApp === ''`, 5000, '素材工坊全部素材');
    const afAll = await page.evalJson(`(() => ({ count: document.querySelector('#af-count').textContent, cards: document.querySelectorAll('#af-grid .af-card').length, moreHidden: document.querySelector('#af-more').hidden, moreText: document.querySelector('#af-more').textContent, activeCards: document.querySelectorAll('#af-grid .af-card.is-active').length, policyText: document.querySelector('#af-policy').innerText.replace(/\\s+/g, ' ').trim().slice(0, 140) }))()`);
    add('阶段 D 素材工坊：取消模板筛选回到全库（首屏 36 件 + 分页按钮），选中项保留', afAll.cards === 36 && afAll.moreHidden === false && afAll.moreText.includes('显示更多') && afAll.activeCards === 1 && afAll.count.startsWith(`${AF.counts.published.toLocaleString('en-US')} / ${AF.counts.published.toLocaleString('en-US')}`), `${afAll.count} | ${afAll.moreText} | ${afAll.policyText}`);

    await page.evaluate("document.querySelector('[data-af-filter=\"kind\"][data-af-value=\"image\"]').click(); true");
    await page.waitFor(`document.body.dataset.afFiltered === '${AF.counts.byKind.image}'`, 5000, '素材工坊 图片');
    await sleep(140);
    await page.evaluate("document.querySelector('[data-af-filter=\"license\"][data-af-value=\"CC-BY-4.0\"]').click(); true");
    const aiImageCount = afCount((a) => a.kind === 'image' && a.license === 'CC-BY-4.0');
    await page.waitFor(`document.body.dataset.afFiltered === '${aiImageCount}'`, 5000, '素材工坊 图片+CC BY');
    await sleep(140);
    await page.evaluate("document.querySelector('[data-af-filter=\"origin\"][data-af-value=\"ai\"]').click(); true");
    await page.waitFor(`document.body.dataset.afFiltered === '${aiImageCount}'`, 5000, '素材工坊 图片+CC BY+AI');
    const afImg = await page.evalJson(`(() => ({
      count: document.querySelector('#af-count').textContent,
      cards: Array.from(document.querySelectorAll('#af-grid .af-card')).map((c) => ({ id: c.dataset.assetId, kind: c.dataset.kind })),
      activeChips: Array.from(document.querySelectorAll('.af-chip.is-active')).map((c) => c.textContent.replace(/\\s+/g, ' ').trim()),
      moreHidden: document.querySelector('#af-more').hidden,
    }))()`);
    const aiImageIds = new Set(AF.assets.filter((a) => a.kind === 'image' && a.license === 'CC-BY-4.0' && a.origin === 'ai').map((a) => a.id));
    add(
      `阶段 D 素材工坊：类别 / 许可 / 来源三组筛选叠加（图片 ∩ CC BY 4.0 ∩ AI = ${aiImageCount} 件）`,
      afImg.cards.length === 36 && afImg.cards.every((c) => c.kind === 'image' && aiImageIds.has(c.id)) && afImg.activeChips.length === 5 && afImg.activeChips.some((t) => t.startsWith('图片')) && afImg.activeChips.some((t) => t.startsWith('CC BY 4.0')) && afImg.activeChips.some((t) => t.startsWith('AI 生成')) && afImg.moreHidden === false,
      `${afImg.count} | 36 张均为 AI 图片 · 激活筛选 ${afImg.activeChips.join(' / ')}`,
    );
    await page.evaluate("document.querySelector('#af-more').click(); true");
    await sleep(220);
    const afMore = await page.evalJson(`(() => ({ cards: document.querySelectorAll('#af-grid .af-card').length }))()`);
    add('阶段 D 素材工坊：分页「显示更多」加载到 72 件', afMore.cards === 72, `cards=${afMore.cards}`);
    for (const g of ['type', 'license', 'origin', 'kind']) {
      await page.evaluate(`(() => { const el = document.querySelector('[data-af-filter="${g}"][data-af-value="all"]'); el?.click(); return !!el; })()`);
      await sleep(150);
    }
    await page.waitFor(`document.body.dataset.afFiltered === '${AF.counts.published}'`, 5000, '素材工坊重置筛选');

    // 选中一件 AI 图片：详情 / 复制署名 / 下载原文件（sha256 校验）/ 署名 .txt / 全库 ATTRIBUTION.md
    const aiImage = AF.assets.find((a) => a.kind === 'image' && a.origin === 'ai' && a.app === 'lane-runner') ?? AF.assets.find((a) => a.kind === 'image' && a.origin === 'ai');
    await setSearch(page, aiImage.id);
    await page.waitFor(`document.body.dataset.afFiltered === '${afCount((a) => afQueryMatch(a, aiImage.id))}' && !!document.querySelector('#af-grid .af-card[data-asset-id="${aiImage.id}"]')`, 5000, '素材工坊搜索定位图片');
    await page.evaluate(`document.querySelector('#af-grid .af-card[data-asset-id="${aiImage.id}"]').click(); true`);
    await page.waitFor(`document.body.dataset.afSelected === '${aiImage.id}'`, 3000, '素材工坊选中 AI 图片');
    const afImgView = await page.evalJson(`(() => ({
      title: document.querySelector('#af-inspector .insp-head h2')?.textContent,
      licenseBadge: document.querySelector('#af-inspector .af-head-pills .af-lic')?.textContent,
      previewImg: document.querySelector('#af-inspector .af-preview--image img')?.getAttribute('src'),
      attrib: document.querySelector('#af-attribution')?.value,
      tokens: Array.from(document.querySelectorAll('#af-inspector .af-token')).map((t) => t.textContent.replace(/\\s+/g, ' ').trim()),
      prompt: document.querySelector('#af-inspector .af-prompt')?.textContent?.slice(0, 80),
      downloadHref: document.querySelector('[data-testid="af-download"]')?.getAttribute('href'),
      downloadName: document.querySelector('[data-testid="af-download"]')?.getAttribute('download'),
    }))()`);
    add(
      '阶段 D 素材工坊：选中 AI 图片 → 详情显示大图 / CC BY 4.0 徽标 / 上游模型 / 提示词 / 署名文本',
      afImgView.title === aiImage.title && afImgView.licenseBadge.includes('CC BY 4.0') && afImgView.previewImg === aiImage.url && afImgView.attrib === aiImage.attribution && afImgView.attrib.includes('CC BY 4.0') && afImgView.tokens.length === aiImage.aiModels.length && afImgView.tokens.every((t) => t.includes('Apache-2.0')) && afImgView.downloadHref === aiImage.url && afImgView.downloadName === aiImage.file.split('/').pop() && (aiImage.prompt ? (afImgView.prompt ?? '').length > 0 : true),
      `${aiImage.id} | ${aiImage.aiModels.map((m) => m.name).join(' + ')} | ${afImgView.licenseBadge}`,
    );
    await page.evaluate("document.querySelector('[data-af-action=\"copy-attrib\"]').click(); true");
    await sleep(450);
    const afCopy = await page.evalJson(`(() => ({ via: document.body.dataset.afCopy, toast: document.querySelector('#toast')?.textContent }))()`);
    add('阶段 D 素材工坊：复制署名文本（剪贴板或 execCommand 回退）', ['clipboard', 'execCommand'].includes(afCopy.via) && afCopy.toast.includes('已复制'), `via=${afCopy.via}`);

    await page.evaluate("document.querySelector('[data-testid=\"af-download\"]').click(); true");
    const imgFile = await waitDownload(dlDir, aiImage.file.split('/').pop(), 20000);
    const imgBuf = await fsp.readFile(imgFile);
    const imgSha = sha256Hex(imgBuf);
    report.downloads['asset-image'] = { file: path.basename(imgFile), bytes: imgBuf.length, sha256: imgSha, id: aiImage.id };
    add('阶段 D 素材工坊：下载素材原文件 → 落盘字节与 sha256 与目录一致', imgBuf.length === aiImage.bytes && imgSha === aiImage.sha256, `${path.basename(imgFile)} ${imgBuf.length}B sha256=${imgSha.slice(0, 12)}…`);

    await page.evaluate("document.querySelector('[data-af-action=\"download-attrib\"]').click(); true");
    const licName = `${aiImage.app}-${aiImage.sourceId}-LICENSE.txt`;
    const licFile = await waitDownload(dlDir, licName, 10000);
    const licTxt = await fsp.readFile(licFile, 'utf8');
    report.downloads['asset-license-txt'] = { file: licName, bytes: Buffer.byteLength(licTxt) };
    add('阶段 D 素材工坊：下载单件署名 .txt（含署名行 / CC BY 4.0 / 上游模型 / 校验）', licTxt.includes(aiImage.attribution) && licTxt.includes('CC BY 4.0') && licTxt.includes(aiImage.sha256) && licTxt.includes(aiImage.aiModels[0].name), `${licName} ${licTxt.length} 字符`);

    await page.evaluate("document.querySelector('.af-attrib-all').click(); true");
    const attrFile = await waitDownload(dlDir, 'SpecForge-ATTRIBUTION.md', 15000);
    const attrTxt = await fsp.readFile(attrFile, 'utf8');
    const attrSha = sha256Hex(await fsp.readFile(attrFile));
    report.downloads['asset-attribution-md'] = { file: 'SpecForge-ATTRIBUTION.md', bytes: attrTxt.length, sha256: attrSha };
    add('阶段 D 素材工坊：下载全库署名清单 ATTRIBUTION.md（与仓库文件逐字节一致）', attrSha === sha256Hex(AF_ATTR_MD) && attrTxt.includes(aiImage.attribution) && attrTxt.includes('CC BY 4.0'), `SpecForge-ATTRIBUTION.md ${(attrTxt.length / 1024).toFixed(0)}KB`);
    // 清空搜索回到 36 件网格（选中项保留）再截图，留一张完整三栏素材工坊截图
    await setSearch(page, '');
    await page.waitFor(`document.querySelectorAll('#af-grid .af-card').length === 36 && document.body.dataset.afSelected === '${aiImage.id}'`, 5000, '素材工坊截图态');
    const afShotState = await page.evalJson(`(() => ({ activeCards: document.querySelectorAll('#af-grid .af-card.is-active').length, kindMix: Array.from(new Set(Array.from(document.querySelectorAll('#af-grid .af-card')).map((c) => c.dataset.kind))).sort().join(',') }))()`);
    add('阶段 D 素材工坊：清空搜索恢复 36 件网格且保留选中项（截图态）', afShotState.activeCards === 1, `active=${afShotState.activeCards} kinds=${afShotState.kindMix}`);
    await page.screenshot(SHOT_ASSETS);

    // 清空搜索 + 筛选把已选素材排除 → 右侧回到说明态
    await setSearch(page, '');
    await page.evaluate("document.querySelector('[data-af-filter=\"kind\"][data-af-value=\"audio\"]').click(); true");
    await page.waitFor(`document.body.dataset.afFiltered === '${AF.counts.byKind.audio}' && document.body.dataset.afSelected === ''`, 5000, '素材工坊 音频筛选清空选中');
    const afCleared = await page.evalJson(`(() => ({ empty: document.querySelector('#af-inspector .af-insp-empty') !== null, activeCards: document.querySelectorAll('#af-grid .af-card.is-active').length, count: document.querySelector('#af-count').textContent }))()`);
    add('阶段 D 素材工坊：切到「音乐与音效」筛选 → 已选图片被排除，右侧回到说明态', afCleared.empty === true && afCleared.activeCards === 0 && afCleared.count.startsWith(`${AF.counts.byKind.audio} / `), afCleared.count);

    // 程序化音效（CC0）：试听控件 + 无需署名徽标
    const sfx = AF.assets.find((a) => a.kind === 'audio' && a.origin === 'procedural' && a.type === 'sfx');
    await setSearch(page, sfx.id);
    await page.waitFor(`document.body.dataset.afFiltered === '${afCount((a) => afQueryMatch(a, sfx.id))}' && !!document.querySelector('#af-grid .af-card[data-asset-id="${sfx.id}"]')`, 5000, '素材工坊定位音效');
    await page.evaluate(`document.querySelector('#af-grid .af-card[data-asset-id="${sfx.id}"]').click(); true`);
    await page.waitFor(`document.body.dataset.afSelected === '${sfx.id}'`, 3000, '素材工坊选中音效');
    const afSfxView = await page.evalJson(`(() => ({ title: document.querySelector('#af-inspector .insp-head h2')?.textContent, badge: document.querySelector('#af-inspector .af-head-pills .af-lic')?.textContent, audioSrc: document.querySelector('#af-inspector .af-preview--audio audio')?.getAttribute('src'), attrib: document.querySelector('#af-attribution')?.value, tokens: document.querySelectorAll('#af-inspector .af-token').length }))()`);
    add('阶段 D 素材工坊：程序化音效（CC0）→ 可播放 audio 控件 / 无需署名徽标 / 署名行保持 CC0', afSfxView.title === sfx.title && afSfxView.badge.includes('CC0 1.0') && afSfxView.badge.includes('无需署名') && afSfxView.audioSrc === sfx.url && afSfxView.attrib === sfx.attribution && afSfxView.attrib.includes('CC0 1.0') && afSfxView.tokens === 0, `${sfx.id} | ${afSfxView.badge}`);

    // 片头视频（Wan2.2 I2V-A14B，CC BY 4.0）：视频卡 + video 控件 + 署名含上游模型
    const videoAsset = AF.assets.find((a) => a.kind === 'video' && a.type === 'video');
    await page.evaluate("document.querySelector('[data-af-filter=\"kind\"][data-af-value=\"all\"]').click(); true");
    await sleep(160);
    await setSearch(page, videoAsset.id);
    await page.waitFor(`document.body.dataset.afFiltered === '${afCount((a) => afQueryMatch(a, videoAsset.id))}' && !!document.querySelector('#af-grid .af-card[data-asset-id="${videoAsset.id}"]')`, 5000, '素材工坊定位片头视频');
    await page.evaluate(`document.querySelector('#af-grid .af-card[data-asset-id="${videoAsset.id}"]').click(); true`);
    await page.waitFor(`document.body.dataset.afSelected === '${videoAsset.id}'`, 3000, '素材工坊选中片头视频');
    const afVideoView = await page.evalJson(`(() => ({ title: document.querySelector('#af-inspector .insp-head h2')?.textContent, videoPreview: document.querySelector('#af-inspector .af-preview--video') !== null, videoSrc: document.querySelector('#af-inspector .af-preview--video video')?.getAttribute('src'), videoControls: document.querySelector('#af-inspector .af-preview--video video')?.controls === true, badge: document.querySelector('#af-inspector .af-head-pills .af-lic')?.textContent, attrib: document.querySelector('#af-attribution')?.value, glyph: document.querySelector('#af-grid .af-card[data-asset-id="${videoAsset.id}"] .af-glyph')?.textContent, tokens: document.querySelectorAll('#af-inspector .af-token').length }))()`);
    add('阶段 D 素材工坊：片头视频（Wan2.2 I2V-A14B → CC BY 4.0 需署名）→ video 控件 / 片头标题 / 署名含上游模型', videoAsset.title.includes('片头视频') && videoAsset.license === 'CC-BY-4.0' && afVideoView.title === videoAsset.title && afVideoView.videoPreview === true && afVideoView.videoSrc === videoAsset.url && afVideoView.videoControls === true && afVideoView.glyph === '▶' && afVideoView.badge.includes('CC BY 4.0') && afVideoView.badge.includes('需署名') && afVideoView.attrib === videoAsset.attribution && afVideoView.attrib.includes('Wan2.2') && afVideoView.tokens >= 5, `${videoAsset.id} | ${afVideoView.badge} | tokens=${afVideoView.tokens}`);

    // 四槽位过场视频（片头轻量 / 片头高清母版 / 片尾 / 开局转场，Wan2.2 I2V-A14B → CC BY 4.0）：各 20 条 + 动态预览文案
    const slotChecks = [
      ['intro', '片头视频', '片头视频（MP4 · H.264 832×384 · 无音轨）'],
      ['intro-master', '片头母版视频（1280×592）', '片头高清母版（MP4 · H.264 1280×592 · 无音轨）'],
      ['outro', '片尾视频', '片尾视频（MP4 · H.264 832×384 · 无音轨）'],
      ['transition', '开局转场视频', '开局转场视频（MP4 · H.264 832×384 · 无音轨）'],
    ];
    let slotFilterOk = true;
    const slotDetail = [];
    await setSearch(page, '');
    await page.waitFor(`document.body.dataset.afFiltered === '${AF.counts.published}' && !document.querySelector('#search').value`, 5000, '素材工坊清空搜索回到全库');
    for (const [slot, titleWord, caption] of slotChecks) {
      const n = afCount((a) => a.type === 'video' && a.sourceId === slot);
      await page.evaluate(`document.querySelector('[data-af-filter="videoSlot"][data-af-value="${slot}"]').click(); true`);
      await sleep(180);
      const v = await page.evalJson(`(() => ({
        filtered: document.body.dataset.afFiltered,
        cards: document.querySelectorAll('#af-grid .af-card').length,
        slots: Array.from(new Set(Array.from(document.querySelectorAll('#af-grid .af-card')).map((c) => c.dataset.videoSlot))),
        active: document.querySelector('[data-af-filter="videoSlot"].is-active')?.dataset.afValue,
      }))()`);
      const item = slot === 'intro-master' ? AF.assets.find((a) => a.type === 'video' && a.sourceId === slot) : null;
      let capOk = true;
      if (item) {
        await setSearch(page, item.id);
        await page.waitFor(`document.body.dataset.afFiltered === '${afCount((a) => a.type === 'video' && a.sourceId === slot && afQueryMatch(a, item.id))}' && !!document.querySelector('#af-grid .af-card[data-asset-id="${item.id}"]')`, 5000, `素材工坊定位 ${slot}`);
        await page.evaluate(`document.querySelector('#af-grid .af-card[data-asset-id="${item.id}"]').click(); true`);
        await page.waitFor(`document.body.dataset.afSelected === '${item.id}'`, 3000, `素材工坊选中 ${slot}`);
        const label = await page.evaluate("document.querySelector('#af-inspector .af-preview--video small')?.textContent ?? ''");
        capOk = label.includes(caption);
        slotDetail.push(`${slot}=${n}${capOk ? '' : '（预览文案不符：' + label + '）'}`);
        await setSearch(page, '');
        await sleep(160);
      } else {
        slotDetail.push(`${slot}=${n}`);
      }
      const titleOk = AF.assets.some((a) => a.type === 'video' && a.sourceId === slot && String(a.title).includes(titleWord));
      if (v.filtered !== String(n) || v.cards !== Math.min(36, n) || v.slots.length !== 1 || v.slots[0] !== slot || v.active !== slot || !titleOk || !capOk) {
        slotFilterOk = false;
        slotDetail.push(`[FAIL filtered=${v.filtered}/${n} cards=${v.cards} slots=${v.slots.join(',')} active=${v.active} title=${titleOk} cap=${capOk}]`);
      }
    }
    await page.evaluate("document.querySelector('[data-af-filter=\"videoSlot\"][data-af-value=\"all\"]').click(); true");
    await sleep(160);
    add('阶段 D 素材工坊：过场视频四槽位筛选（片头 20 / 片头母版 20 / 片尾 20 / 开局转场 20）→ 各自独立筛选 + 母版 1280×592 预览文案', slotFilterOk && AF.assets.filter((a) => a.type === 'video').length === 80, slotDetail.join(' · '));

    // 3D 模型（Blender 原创建模，CC0）：模型卡 + 跳回来源模板
    await page.evaluate("document.querySelector('[data-af-filter=\"kind\"][data-af-value=\"all\"]').click(); true");
    await sleep(160);
    await setSearch(page, '');
    const model = AF.assets.find((a) => a.kind === 'model');
    await setSearch(page, model.id);
    await page.waitFor(`document.body.dataset.afFiltered === '${afCount((a) => afQueryMatch(a, model.id))}' && !!document.querySelector('#af-grid .af-card[data-asset-id="${model.id}"]')`, 5000, '素材工坊定位模型');
    await page.evaluate(`document.querySelector('#af-grid .af-card[data-asset-id="${model.id}"]').click(); true`);
    await page.waitFor(`document.body.dataset.afSelected === '${model.id}'`, 3000, '素材工坊选中模型');
    const afModelView = await page.evalJson(`(() => ({ title: document.querySelector('#af-inspector .insp-head h2')?.textContent, modelPreview: document.querySelector('#af-inspector .af-preview--model') !== null, openTemplate: document.querySelector('#af-inspector [data-open-template]')?.dataset.openTemplate, badge: document.querySelector('#af-inspector .af-head-pills .af-lic')?.textContent, attrib: document.querySelector('#af-attribution')?.value, modeText: document.querySelector('#af-inspector')?.innerText.includes('Blender 原创建模'), tokens: document.querySelectorAll('#af-inspector .af-token').length }))()`);
    add('阶段 D 素材工坊：3D 模型（Blender 原创建模 → CC BY 4.0 需署名）→ 模型卡 / 署名含「无外部生成模型」/ 可跳回来源模板', afModelView.title === model.title && afModelView.modelPreview === true && afModelView.openTemplate === `3d:${model.app}` && afModelView.badge.includes('CC BY 4.0') && afModelView.badge.includes('需署名') && afModelView.attrib === model.attribution && afModelView.attrib.includes('无外部生成模型') && afModelView.tokens === 0 && afModelView.modeText === true && model.origin === 'blender' && model.license === 'CC-BY-4.0', `${model.id} | ${afModelView.badge}`);

    // 使用方联动：素材 → 模板（工作台），模板 inspector → 素材工坊
    await page.evaluate("document.querySelector('#af-inspector [data-open-template]').click(); true");
    await page.waitFor(`document.body.dataset.mode === 'workbench' && document.body.dataset.selectedId === '3d:${model.app}' && document.querySelector('#assets-workspace').hidden === true && document.querySelector('#workbench-workspace').hidden === false`, 8000, '素材工坊跳回 3D 模板');
    const jumpBack = await page.evalJson(`(() => ({ mode: document.querySelector('.mode-tab.is-active')?.dataset.mode, activeKind: document.querySelector('.kind-tab.is-active')?.dataset.kind, activeRuntime: document.querySelector('#primary-filter .primary-chip.is-active')?.dataset.runtime, inspectorId: document.querySelector('.insp-id')?.textContent }))()`);
    add('阶段 D 使用方联动：从素材详情跳回 3D 模板 → 工作台恢复并选中来源模板', jumpBack.mode === 'workbench' && jumpBack.activeKind === 'games' && jumpBack.inspectorId === `3d:${model.app}`, `${jumpBack.inspectorId}`);
    await page.waitFor(`!!document.querySelector('#inspector [data-open-assets-app="${model.app}"]')`, 8000, '模板 inspector 的素材入口');
    const appAssets = AF.apps[model.app].assets;
    await page.evaluate(`document.querySelector('#inspector [data-open-assets-app="${model.app}"]').click(); true`);
    await page.waitFor(`document.body.dataset.mode === 'assets' && document.body.dataset.afApp === '${model.app}' && document.body.dataset.afFiltered === '${appAssets}'`, 10000, '模板 inspector 跳入素材工坊');
    const jumpIn = await page.evalJson(`(() => ({ app: document.querySelector('#af-app-select').value, cards: document.querySelectorAll('#af-grid .af-card').length, count: document.querySelector('#af-count').textContent, selected: document.body.dataset.afSelected, search: document.querySelector('#search').value, activeChips: Array.from(document.querySelectorAll('.af-chip.is-active')).map((c) => c.dataset.afFilter).join(',') }))()`);
    add(`阶段 D 使用方联动：从 3D 模板 inspector 跳入素材工坊 → 自动按该模板筛选（${appAssets} 件，首屏 ${Math.min(36, appAssets)}）并选中首件`, jumpIn.app === model.app && jumpIn.cards === Math.min(36, appAssets) && jumpIn.count.startsWith(`${appAssets} / `) && !!jumpIn.selected && jumpIn.search === '' && jumpIn.activeChips === 'kind,type,videoSlot,license,origin', `${model.app} · ${jumpIn.count} · 选中 ${jumpIn.selected} · 激活筛选 ${jumpIn.activeChips}`);
    await page.evaluate("document.querySelector('.mode-tab[data-mode=\"workbench\"]').click(); true");
    await page.waitFor("document.body.dataset.mode === 'workbench' && document.querySelector('#workbench-workspace').hidden === false && document.querySelector('#assets-workspace').hidden === true", 5000, '回到工作台');

    report.console = {
      exceptions: buckets.exceptions,
      consoleErrors: buckets.consoleErrors.filter((t) => !/favicon/i.test(t)),
      loadingFailed: buckets.loadingFailed.slice(0, 10),
    };
    add('页面零未捕获异常、零控制台错误', report.console.exceptions.length === 0 && report.console.consoleErrors.length === 0, `exceptions=${report.console.exceptions.length} consoleErrors=${report.console.consoleErrors.length} loadingFailed=${buckets.loadingFailed.length}`);
    await page.close();
  });
} catch (err) {
  failed += 1;
  add('冒烟脚本未抛异常', false, err instanceof Error ? (err.stack ?? err.message) : String(err));
} finally {
  if (server) {
    try {
      await server.close();
    } catch {
      try {
        server.httpServer.close();
      } catch {
        /* ignore */
      }
    }
  }
}

failed += checks.filter((c) => !c.ok).length;
report.checks = checks;
report.finishedAt = new Date().toISOString();
report.ok = failed === 0;
await fsp.mkdir(PROBES, { recursive: true });
await fsp.writeFile(REPORT, `${JSON.stringify(report, null, 2)}\n`);
const passed = checks.filter((c) => c.ok).length;
console.log(`\n[smoke-workbench] ${passed}/${checks.length} 通过 → ${path.relative(REPO_ROOT, REPORT)}`);
process.exit(failed === 0 ? 0 : 1);
