// 英文模式全量残留审计（Phase B/C/D/E）：在 ?lang=en 下遍历
// 游戏 2D/3D 与全部题材、应用标签与 7 分类、能力筛选面板与已选 chips、搜索/空状态/跨标签提示、
// 12 个 Web 应用预览 + Web AppSpec、2D/3D 制作档案、生成管线抽屉、空名称校验、素材工坊首页与素材详情、
// 四个法律弹窗与页脚，扫描可见文本与 title/aria-label/placeholder/alt/option 中的中文（CJK）。
// 输出 docs/probes/2027-01-01-en-audit.json；0 findings 视为通过。
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import { withEdge, openPage, sleep } from '../engines/3d/scripts/studio-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const OUT = path.join(ROOT, 'docs', 'probes', '2027-01-01-en-audit.json');
const CATALOG = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog', 'catalog.json'), 'utf8'));
const WEB_APPS = CATALOG.entries.filter((e) => e.engine === 'web');
const CJK_CONTENT_APPS = new Set(['hanzi-autopsy', 'measure-zoo', 'poem-vending']);
const DIST = path.join(ROOT, 'apps', 'workbench', 'dist');
if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('[audit-en] 缺少 apps/workbench/dist —— 先运行 npm run workbench:build');
  process.exit(2);
}

const scanExpr = `(() => {
  const re = /[\\u3400-\\u9fff]/;
  const out = [];
  const skipped = (el) => el.closest('script,style,noscript,textarea,template,[hidden],#btn-lang');
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 || r.height > 0; };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walker.nextNode())) {
    const el = n.parentElement; if (!el || skipped(el)) continue;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') continue;
    const txt = (n.nodeValue || '').trim();
    if (txt && re.test(txt) && visible(el)) out.push({ kind: 'text', tag: el.tagName, cls: String(el.className).slice(0, 36), text: txt.slice(0, 110) });
  }
  for (const el of document.querySelectorAll('[title],[aria-label],[placeholder],[alt]')) {
    if (skipped(el)) continue;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden') continue;
    for (const attr of ['title', 'aria-label', 'placeholder', 'alt']) {
      const v = el.getAttribute(attr);
      if (v && re.test(v) && visible(el)) out.push({ kind: attr, tag: el.tagName, id: el.id, cls: String(el.className).slice(0, 30), text: v.slice(0, 110) });
    }
  }
  for (const sel of document.querySelectorAll('select')) {
    if (skipped(sel)) continue;
    for (const opt of sel.options) { const t = (opt.textContent || '').trim(); if (t && re.test(t)) out.push({ kind: 'option', tag: 'OPTION', text: t.slice(0, 110) }); }
  }
  // 去重
  const seen = new Set();
  return out.filter((x) => { const k = x.kind + '|' + (x.id || '') + '|' + (x.text || ''); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 40);
})()`;

const server = await preview({ configFile: path.join(ROOT, 'apps', 'workbench', 'vite.config.ts'), preview: { host: '127.0.0.1', port: 5194, strictPort: false, open: false } });
const base = server.resolvedUrls?.local?.[0] ?? 'http://127.0.0.1:5194/';
const report = { startedAt: new Date().toISOString(), baseUrl: base, steps: 0, findings: [], iframeFindings: [], consoleErrors: { exceptions: [], consoleErrors: [] } };

try {
  await withEdge('forge-en-audit-', async ({ conn }) => {
    const buckets = { exceptions: [], consoleErrors: [], loadingFailed: [] };
    const page = await openPage(conn, 'about:blank', { width: 1440, height: 900, deviceScaleFactor: 1, buckets });
    const step = async (name) => {
      await sleep(260);
      let f = await page.evalJson(scanExpr);
      // hanzi-autopsy 的配置项 char 是「被解剖的汉字」内容本身（明 / 休 / 森 / 看），
      // 与 iframe 内契约放行的汉字内容同口径；其余 chrome / 配置面板标签仍必须英文。
      if (/hanzi-autopsy/.test(name) && f.length) {
        const allowed = new Set(['明', '休', '森', '看']);
        const cleaned = [];
        for (const item of f) {
          if (item.items) { item.items = item.items.filter((x) => !(x.tag === 'BUTTON' && String(x.cls || '').includes('seg-btn') && allowed.has(x.text) && (x.kind === 'text' || x.kind === 'title'))); if (item.items.length) cleaned.push(item); }
          else if (!(item.tag === 'BUTTON' && String(item.cls || '').includes('seg-btn') && allowed.has(item.text))) cleaned.push(item);
        }
        f = cleaned;
      }
      report.steps += 1;
      if (f.length) report.findings.push({ step: name, items: f });
    };
    const click = (sel) => page.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.click(); return true; })()`);
    const goto = async (q) => {
      await page.goto(base + q);
      await page.waitFor("document.body.dataset.ready === '1' && document.body.dataset.catalogCount === '203' && document.documentElement.lang === 'en'", 25000, `ready ${q}`);
      await sleep(350);
    };

    await goto('?lang=en');
    await step('boot-games-all');

    // 游戏：2D / 3D + 全部题材
    for (const rt of ['2d', '3d']) {
      await click(`#primary-filter [data-runtime="${rt}"]`);
      await step(`games-${rt}-all-cats`);
      const cats = await page.evalJson(`Array.from(document.querySelectorAll('#category-bar .cat-chip')).map((b) => b.dataset.category)`);
      for (const cat of cats) {
        await click(`#category-bar [data-category="${cat}"]`);
        await step(`games-${rt}-cat-${cat}`);
      }
      await click('#category-bar [data-category="all"]');
    }
    // 3D 模板 + GameSpec + 空名校验
    await click('#primary-filter [data-runtime="3d"]');
    await sleep(450);
    await page.waitFor("document.querySelector('#template-list [data-entry-id=\"3d:lane-runner\"]') !== null", 5000, 'lane-runner card');
    await click('#template-list [data-entry-id="3d:lane-runner"]');
    await page.waitFor("document.body.dataset.selectedId === '3d:lane-runner'", 8000, 'lane-runner selected');
    await sleep(500);
    await step('game-3d-lane-runner');
    await page.waitFor("document.body.dataset.specState === 'ready'", 15000, '3d spec');
    await click('[data-testid="open-gamespec"]');
    await page.waitFor("document.body.dataset.specModal === 'open'", 5000, '3d spec open');
    await step('gamespec-3d');
    await click('#spec-close');

    // 应用标签：全部 + 7 分类
    await click('.kind-tab[data-kind="apps"]');
    await step('apps-all');
    const fams = await page.evalJson(`Array.from(document.querySelectorAll('#primary-filter .primary-chip')).map((b) => b.dataset.family || b.dataset.primaryId)`);
    for (const fam of fams) {
      await click(`#primary-filter [data-family="${fam}"]`);
      await step(`apps-family-${fam}`);
    }
    await click('#primary-filter [data-family="all"]');
    // 能力面板打开态
    await click('#cap-filter-btn');
    await page.waitFor("document.body.dataset.capPanel === 'open'", 3000, 'cap open');
    await step('cap-panel-open');
    await click('#cap-panel [data-cap-key="offline"]');
    await click('#cap-panel [data-cap-key="audio"]');
    await click('#cap-apply');
    await step('cap-applied');
    await click('#cap-filter-btn');
    await click('#cap-panel #cap-clear');
    await click('#cap-apply');
    // 搜索
    const setSearch = async (v) => {
      await page.evaluate(`(() => { const el = document.querySelector('#search'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
      await sleep(280);
    };
    await setSearch('Pomodoro');
    await step('apps-search-Pomodoro');
    await setSearch('zzzz-no-match');
    await step('apps-empty-search');
    await setSearch('');
    // 仅看收藏（应用无收藏 → 空状态 + 跨标签提示）
    await click('#fav-toggle');
    await step('apps-fav-empty');
    await click('#fav-toggle');
    // 展示分类（已补齐，不再为空）
    await click('#primary-filter [data-family="showcase"]');
    await step('apps-family-showcase');
    await click('#primary-filter [data-family="all"]');
    // 跨标签搜索提示（游戏搜 Pomodoro → 提示应用有 1 个）
    await click('.kind-tab[data-kind="games"]');
    await click('#primary-filter [data-runtime="all"]');
    await setSearch('Pomodoro');
    await step('games-cross-tab-hint');
    const hint = await click('[data-testid="cross-tab-query-hint"]');
    if (hint) await step('cross-tab-jump-apps');
    await setSearch('');

    // 全部 60 个 Web 应用预览 + Web AppSpec（含 48 个 Curio，按目录 slug 遍历）
    for (const { slug } of WEB_APPS) {
      await goto(`?lang=en&tab=apps&app=web%3A${slug}`);
      await page.waitFor("document.body.dataset.previewState === 'ready'", 25000, `web ${slug} preview`);
      await sleep(300);
      await step(`webapp-${slug}`);
      const cjk = await page.evalJson(`(() => { const d = document.querySelector('#preview-frame').contentDocument; const t = d.body.innerText || ''; const m = t.match(/[\\u3400-\\u9fff]+/g); return { lang: d.documentElement.lang, samples: (m || []).slice(0, 8) }; })()`);
      if (cjk.lang !== 'en' || (cjk.samples.length && !CJK_CONTENT_APPS.has(slug))) report.iframeFindings.push({ app: slug, ...cjk });
      else if (cjk.samples.length && CJK_CONTENT_APPS.has(slug)) report.cjkContentAllowed = [...(report.cjkContentAllowed || []), slug];
      await page.waitFor("document.body.dataset.specState === 'ready'", 15000, `web ${slug} spec`);
      await click('[data-testid="open-gamespec"]');
      await page.waitFor("document.body.dataset.specModal === 'open'", 5000, `web ${slug} spec open`);
      await step(`webapp-spec-${slug}`);
      await click('#spec-close');
    }

    // 2D 模板 + 空名称校验 + 管线抽屉 + 2D GameSpec
    await goto('?lang=en&tab=games&app=2d%3A2048');
    await page.waitFor("document.body.dataset.previewState === 'ready' && document.body.dataset.specState === 'ready'", 30000, '2048 ready');
    await step('game-2d-2048');
    await page.evaluate(`(() => { const el = document.querySelector('#f-name'); if (!el) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ''); el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await sleep(260);
    await step('game-2d-empty-name-validation');
    await page.evaluate(`(() => { const el = document.querySelector('#f-name'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, 'Audit App'); el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    await sleep(260);
    await click('#drawer-toggle');
    await sleep(260);
    await step('drawer-open');
    await click('#drawer-toggle');
    await click('[data-testid="open-gamespec"]');
    await page.waitFor("document.body.dataset.specModal === 'open'", 5000, '2d spec open');
    await step('gamespec-2d');
    await click('#spec-close');

    // 素材工坊：首页 + 搜索/筛选 + 首张素材详情
    await click('.mode-tab[data-mode="assets"]');
    await page.waitFor("document.body.dataset.mode === 'assets' && document.querySelectorAll('#af-grid .af-card').length > 0", 15000, 'assets mode');
    await step('assets-home');
    const firstAsset = await page.evaluate("(() => { const c = document.querySelector('#af-grid .af-card'); if (!c) return ''; c.click(); return c.dataset.assetId || 'clicked'; })()");
    await sleep(350);
    await step('assets-detail-' + (firstAsset || 'none'));
    // 素材筛选下拉逐个切换？
    const selCount = await page.evaluate("document.querySelectorAll('#af-filters select').length");
    if (selCount > 0) await step('assets-filters-visible');
    await click('.mode-tab[data-mode="workbench"]');
    await sleep(250);

    // 页脚四个法律弹窗
    for (const key of ['terms', 'privacy', 'disclaimer', 'copyright']) {
      await click(`[data-legal="${key}"]`);
      await page.waitFor("!document.querySelector('#legal-modal').hidden", 3000, `legal ${key}`);
      await step(`legal-${key}`);
      await click('#legal-close');
      await sleep(120);
    }
    await step('footer');

    report.consoleErrors = {
      exceptions: buckets.exceptions,
      consoleErrors: buckets.consoleErrors.filter((t) => !/favicon/i.test(t)),
    };
    await page.close();
  });
} catch (err) {
  report.error = err instanceof Error ? (err.stack ?? err.message) : String(err);
  report.consoleErrors = report.consoleErrors ?? { exceptions: [], consoleErrors: [] };
} finally {
  await server.close();
}

report.finishedAt = new Date().toISOString();
report.totalFindings = report.findings.reduce((a, f) => a + f.items.length, 0) + report.iframeFindings.length;
report.ok = !report.error && report.totalFindings === 0 && report.consoleErrors.exceptions.length === 0 && report.consoleErrors.consoleErrors.length === 0;
await fsp.mkdir(path.dirname(OUT), { recursive: true });
await fsp.writeFile(OUT, JSON.stringify(report, null, 2));
console.log(`[audit-en] steps=${report.steps} findings=${report.totalFindings} iframe=${report.iframeFindings.length} exceptions=${report.consoleErrors.exceptions.length} consoleErrors=${report.consoleErrors.consoleErrors.length}${report.error ? ' ERROR=' + report.error.split('\n')[0] : ''}`);
if (report.findings.length) for (const f of report.findings.slice(0, 20)) console.log('  ✗', f.step, JSON.stringify(f.items.slice(0, 4)));
if (report.iframeFindings.length) console.log('  iframe:', JSON.stringify(report.iframeFindings));
if (report.consoleErrors.exceptions.length) console.log('  exceptions:', report.consoleErrors.exceptions.slice(0, 3));
if (report.consoleErrors.consoleErrors.length) console.log('  consoleErrors:', report.consoleErrors.consoleErrors.slice(0, 3));
console.log('→', path.relative(ROOT, OUT));
process.exit(report.ok ? 0 : 1);
