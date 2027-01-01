// SpecForge 工作台 UI / 响应式 / 可访问性审计探针：无头 Edge + Vite preview。
// 用法：npm run workbench:build && node scripts/audit-workbench.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import { withEdge, openPage, sleep } from '../engines/3d/scripts/studio-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..');
const OUT = path.join(REPO_ROOT, 'docs', 'probes');
fs.mkdirSync(OUT, { recursive: true });

const REPORT = path.join(OUT, `${new Date().toISOString().slice(0, 10)}-workbench-ui-audit.json`);
const VIEWPORTS = [
  { w: 1440, h: 900, name: 'desktop-1440' },
  { w: 1280, h: 800, name: 'laptop-1280' },
  { w: 1024, h: 768, name: 'tablet-1024' },
  { w: 768, h: 900, name: 'narrow-768' },
  { w: 430, h: 900, name: 'phone-430' },
];

const server = await preview({
  configFile: path.join(REPO_ROOT, 'apps', 'workbench', 'vite.config.ts'),
  preview: { host: '127.0.0.1', port: 5191, strictPort: false, open: false },
});
const baseUrl = server.resolvedUrls?.local?.[0] ?? 'http://127.0.0.1:5191/';
const report = { startedAt: new Date().toISOString(), baseUrl, viewports: [], findings: [] };
const finding = (id, severity, text) => report.findings.push({ id, severity, text });

try {
  await withEdge('forge-ui-audit-', async ({ conn, browser }) => {
    report.browser = browser;
    for (const vp of VIEWPORTS) {
      const buckets = { exceptions: [], consoleErrors: [], loadingFailed: [] };
      const page = await openPage(conn, 'about:blank', { width: vp.w, height: vp.h, deviceScaleFactor: 1, buckets });
      await page.goto(baseUrl);
      await page.waitFor("document.body.dataset.ready === '1'", 25000, 'workbench ready');
      await sleep(350);
      const layout = await page.evalJson(`(() => {
        const r = (sel) => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), right: Math.round(b.right), bottom: Math.round(b.bottom), vis: !!(b.width && b.height) }; };
        const vw = window.innerWidth, vh = window.innerHeight;
        const overflowRight = [...document.querySelectorAll('button, input, .topbar > *, .inspector, .library, .stage-col')]
          .filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.right > vw + 2; }).slice(0, 12)
          .map((el) => (el.id ? '#' + el.id : '.' + (el.className || '').toString().split(' ')[0]) + ':' + Math.round(el.getBoundingClientRect().right));
        const clippedText = [...document.querySelectorAll('.topbar button, .topbar input, .inspector button, .stage-head h1')]
          .filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0).slice(0, 12)
          .map((el) => (el.textContent || el.value || '').trim().slice(0, 28) + ' (' + el.scrollWidth + '>' + el.clientWidth + ')');
        return {
          vw, vh, docScrollW: document.documentElement.scrollWidth, docScrollH: document.documentElement.scrollHeight,
          overflowRight, clippedText,
          rects: { topbar: r('.topbar'), workspace: r('#workbench-workspace'), library: r('.library'), stage: r('.stage-col'), inspector: r('#inspector'), preview: r('#device') },
          tplCardArt: { keyart: document.querySelectorAll('.tpl-art--keyart img').length, img: document.querySelectorAll('.tpl-art--shot').length },
        };
      })()`);
      const a11y = await page.evalJson(`(() => {
        const name = (el) => (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || el.value || '').trim();
        const btns = [...document.querySelectorAll('button')].filter((b) => b.offsetParent !== null);
        const small = btns.filter((b) => { const r = b.getBoundingClientRect(); return r.width < 28 || r.height < 28; }).map((b) => ({ t: name(b).slice(0, 24), w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) }));
        const unnamed = btns.filter((b) => !name(b)).map((b) => b.className);
        const imgsNoAlt = [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length;
        const focusables = [...document.querySelectorAll('button, input, textarea, select, a[href], [tabindex]:not([tabindex="-1"])')].filter((e) => !e.disabled && e.offsetParent !== null).length;
        return { buttons: btns.length, small: small.slice(0, 8), unnamed, imgsNoAlt, focusables };
      })()`);
      const shot = path.join(OUT, `ui-audit-${vp.name}.png`);
      await page.evalJson('(window.scrollTo(0, 0), true)');
      await sleep(120);
      await page.screenshot(shot);
      report.viewports.push({ ...vp, layout, a11y, shot: path.relative(REPO_ROOT, shot), errors: buckets.exceptions.length + buckets.consoleErrors.length });
      await page.close();
    }

    // 2D 模板列表图片化程度 + 预览内文字溢出 + 工作台配置信息密度
    const page = await openPage(conn, 'about:blank', { width: 1440, height: 900, deviceScaleFactor: 1 });
    await page.goto(baseUrl);
    await page.waitFor("document.body.dataset.ready === '1'", 25000, 'ready');
    await page.waitFor("document.body.dataset.previewState === 'ready'", 25000, 'preview ready').catch(() => {});
    await sleep(600);
    const detail = await page.evalJson(`(() => {
      const f = document.querySelector('#preview-frame');
      const d = f.contentDocument;
      const leaks = d ? [...d.querySelectorAll('h1,h2,.title,.logo,.brand,[class*=title]')].filter((el) => el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0).slice(0, 6).map((el) => (el.textContent || '').trim().slice(0, 30) + ' ' + el.scrollWidth + '>' + el.clientWidth) : [];
      return {
        tplArt: { keyart: document.querySelectorAll('.tpl-art--keyart img').length, shot: document.querySelectorAll('.tpl-art--shot').length },
        previewHasKeyart: !!(d && d.querySelector('#sf-keyart')),
        previewKeyartBg: !!(d && d.querySelector('#sf-keyart')) && (f.srcdoc || '').includes('data:image/webp;base64,'),
        previewHasBgm: !!(d && d.querySelector('#sf-bgm')) && (f.srcdoc || '').includes('data:audio/mpeg;base64,'),
        previewLeaks: leaks,
        inspectorSections: [...document.querySelectorAll('#inspector .insp-block h3')].map((h) => h.textContent.trim()),
        themeCards: document.querySelectorAll('#f-theme .swatch').length,
        themePreviewCards: document.querySelectorAll('#f-theme .swatch .swatch-preview').length,
        assetTiers: document.querySelectorAll('#asset-tier-block [data-asset-mode]').length,
        assetTierThumbs: document.querySelectorAll('#asset-tier-block .asset-tier-thumb img, #asset-tier-block .asset-tier-thumb .at-glyph').length,
        optionButtons: document.querySelectorAll('#inspector .seg-btn').length,
        exportButtons: [...document.querySelectorAll('#inspector [data-export]')].map((b) => b.textContent.trim()),
      };
    })()`);
    report.detail2d = detail;
    await page.close();
  });
} finally {
  await server.close();
}

if (report.viewports.some((v) => v.layout.docScrollW > v.vw + 1)) finding('layout-horizontal-overflow', 'high', '窄视口下工作台出现横向溢出（三栏不折叠）');
if (report.viewports.some((v) => v.layout.rects?.inspector?.right > v.vw + 2)) finding('inspector-offscreen', 'high', '窄视口下右侧配置栏被挤出视口');
if (report.viewports[0]?.layout.tplCardArt.keyart !== 123) finding('2d-list-not-image-first', 'medium', '2D 模板列表未全部使用 123 张 AI 主视觉缩略图');
const d2 = report.detail2d;
if (!d2 || (d2.themePreviewCards ?? 0) < d2.themeCards || (d2.assetTiers ?? 0) < 4 || (d2.assetTierThumbs ?? 0) < 4) {
  finding('inspector-text-first', 'medium', '配置面板缺少带预览图的模块化卡片（皮肤预览卡 / 素材档位缩略图卡）');
}
if (!d2?.previewHasBgm) finding('2d-preview-missing-bgm', 'medium', '2D 标准档预览未内联循环 BGM 或控制器');
if (report.viewports[0]?.a11y.unnamed.length) finding('button-unnamed', 'medium', '存在无可访问名称的按钮：' + report.viewports[0].a11y.unnamed.join(','));
if (report.viewports[0]?.a11y.small.length) finding('target-small', 'low', '部分按钮点击目标 < 28px：' + JSON.stringify(report.viewports[0].a11y.small));
if (report.detail2d?.previewLeaks?.length) finding('preview-text-clip', 'medium', '2D 预览内标题文字溢出：' + report.detail2d.previewLeaks.join(' | '));
report.finishedAt = new Date().toISOString();
fs.writeFileSync(REPORT, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ report: path.relative(REPO_ROOT, REPORT), findings: report.findings, viewports: report.viewports.map((v) => ({ name: v.name, scrollW: v.layout.docScrollW, overflow: v.layout.overflowRight.length, inspectorRight: v.layout.rects?.inspector?.right, inspectorVis: v.layout.rects?.inspector?.vis })), detail2d: report.detail2d }, null, 2));
