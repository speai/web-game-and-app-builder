/**
 * M3 正式探针：2D 游戏内固定标签英文验收。
 *
 * 遍历 123 个 2D 模板的英文工作台预览，验证：
 *  1. 翻译层已注入（window.__SF_I18N_2D__），词典与动态规则生效；
 *  2. 共享工具栏 / PWA 元素（#sf-bgm-btn、[id^="pwa-"]）的文本与 aria-label 无中文；
 *  3. 初始画面中残留中文不再命中词典固定标签（即固定标签已全部英文化）；
 *  4. 动态样本（第 X 行第 Y 列，空位 / 剩余 N 颗心 / 难度：标准 · 提示 N 次 / 笔记 关 等）翻译正确；
 *  5. 统计各模板残留的玩法提示、题库、物品名等内容型中文（保留中文，不做机翻）。
 *
 * 用法：node scripts/probe-2d-en.mjs [输出JSON] [可选逗号分隔slug]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import { withEdge, openPage, sleep } from '../engines/3d/scripts/studio-harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.argv[2] || path.join(ROOT, 'docs', 'probes', '2027-01-01-2d-en.json');
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog/catalog.json'), 'utf8'));
const entries = catalog.entries.filter((e) => e.engine === '2d');
const only = process.argv[3] ? process.argv[3].split(',') : null;
const list = only ? entries.filter((e) => only.includes(e.slug)) : entries;

const server = await preview({
  configFile: path.join(ROOT, 'apps', 'workbench', 'vite.config.ts'),
  preview: { host: '127.0.0.1', port: 5197, strictPort: false, open: false },
});
const baseUrl = server.resolvedUrls?.local?.[0] ?? 'http://127.0.0.1:5197/';
const report = [];

try {
  await withEdge('probe2d-en-', async ({ conn }) => {
    const buckets = { exceptions: [], consoleErrors: [], loadingFailed: [] };
    const page = await openPage(conn, 'about:blank', { width: 1440, height: 900, deviceScaleFactor: 1, buckets });
    for (const entry of list) {
      const url = `${baseUrl}?lang=en&tab=games&runtime=2d&app=${encodeURIComponent(entry.id)}`;
      try {
        await page.goto(url);
        await page.waitFor("document.body.dataset.ready === '1' && document.body.dataset.previewState === 'ready'", 25000, `ready ${entry.slug}`);
        await sleep(700);
        const info = await page.evalJson(`(() => {
          const f = document.querySelector('#preview-frame');
          let doc = null;
          try { doc = f?.contentDocument; } catch (e) {}
          if (!doc || !doc.body) return { error: 'no doc' };
          const win = doc.defaultView;
          const api = win && win.__SF_I18N_2D__;
          const dict = api && api.dict ? api.dict : {};
          const hasKey = (s) => Object.prototype.hasOwnProperty.call(dict, s);
          const texts = new Set();
          const attrs = [];
          const re = /[\\u3400-\\u9fff]/;
          const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
          let n;
          while ((n = walker.nextNode())) {
            const el = n.parentElement;
            if (!el || ['SCRIPT','STYLE','NOSCRIPT'].includes(el.tagName)) continue;
            const txt = (n.nodeValue || '').replace(/\\s+/g, ' ').trim();
            if (!txt || !re.test(txt)) continue;
            const cs = doc.defaultView.getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden') continue;
            texts.add(txt.slice(0, 140));
          }
          for (const el of doc.querySelectorAll('[aria-label],[title],[placeholder],[alt]')) {
            for (const a of ['aria-label','title','placeholder','alt']) {
              const v = el.getAttribute(a);
              if (v && re.test(v)) attrs.push({ tag: el.tagName, id: el.id || '', cls: String(el.className || '').slice(0,40), a, v: v.slice(0,100) });
            }
          }
          const allTexts = [...texts];
          const fixedTexts = allTexts.filter(hasKey);
          const fixedAttrs = attrs.filter(x => {
            const t = x.v.trim();
            if (hasKey(t)) return true;
            if (/^第 \\d+ 行第 \\d+ 列/.test(t) || /^空位，第 \\d+ 行第 \\d+ 列/.test(t) || /^数字 \\d+$/.test(t)) return true;
            return false;
          });
          const chrome = [];
          for (const el of doc.querySelectorAll('[id^="sf-"],[id^="pwa-"]')) {
            const tag = el.tagName;
            if (['SCRIPT','STYLE','AUDIO','LINK','META'].includes(tag)) continue;
            for (const a of ['aria-label','title','placeholder','alt']) {
              const v = el.getAttribute(a);
              if (v && re.test(v)) chrome.push(el.id + '[' + a + ']=' + v);
            }
            if (['BUTTON','DIV','SPAN','P','A'].includes(tag)) {
              const t = (el.textContent || '').replace(/\\s+/g, ' ').trim();
              if (t && re.test(t)) chrome.push(el.id + '[text]=' + t.slice(0, 80));
            }
          }
          const bgm = doc.getElementById('sf-bgm-btn');
          const samples = [
            ['背景音乐：点击静音', true],
            ['进入全屏', true],
            ['再来一局', true],
            ['下一关', true],
            ['第 3 行第 4 列，空位', true],
            ['剩余 3 颗心', true],
            ['难度：标准 · 提示 3 次', true],
            ['笔记 关', true],
            ['向左移动', true],
            ['空位，第 1 行第 2 列', true],
            ['滑动棋盘移动方块', false]
          ];
          const sampleFails = [];
          if (!api) sampleFails.push('no api');
          else for (const [src, wantEn] of samples) {
            const out = api.tr(src);
            const hasCjk = /[\\u3400-\\u9fff]/.test(out);
            if (wantEn && hasCjk) sampleFails.push(src + ' -> ' + out);
            if (!wantEn && out !== src) sampleFails.push(src + ' (content touched)');
          }
          return {
            lang: doc.documentElement.lang,
            title: doc.title,
            hasI18n: !!api,
            dictSize: api ? api.dictSize : 0,
            ruleCount: api ? api.rules : 0,
            bgmLabel: bgm ? (bgm.getAttribute('aria-label') || '') : '',
            chromeCjk: chrome,
            texts: allTexts,
            attrs: attrs.slice(0, 60),
            fixedTexts,
            fixedAttrs: fixedAttrs.slice(0, 30),
            sampleFails,
            bodyLen: doc.body.innerText.length
          };
        })()`);
        const fixedViolations = (info.fixedTexts?.length || 0) + (info.fixedAttrs?.length || 0) + (info.chromeCjk?.length || 0) + (info.sampleFails?.length || 0);
        const ok = !info.error && info.hasI18n && fixedViolations === 0;
        report.push({ slug: entry.slug, id: entry.id, ok, fixedViolations, ...info });
        console.log(`${ok ? 'OK ' : 'FAIL'} ${entry.slug}: residual texts=${info.texts?.length || 0} attrs=${info.attrs?.length || 0} fixedViolations=${fixedViolations}`);
      } catch (err) {
        report.push({ slug: entry.slug, id: entry.id, ok: false, error: String(err?.message || err).slice(0, 300) });
        console.log(`ERROR ${entry.slug}: ${String(err?.message || err).slice(0, 160)}`);
      }
    }
    await page.close();
  }, { timeoutMs: 900000 });
} finally {
  await server.close();
}

const okEntries = report.filter((x) => x.ok);
const summary = {
  generatedAt: new Date().toISOString(),
  status: okEntries.length === report.length && report.length > 0 ? 'PASS' : 'FAIL',
  total: report.length,
  passed: okEntries.length,
  failed: report.length - okEntries.length,
  filtered: only ? only : null,
  dictSize: okEntries[0]?.dictSize ?? 0,
  ruleCount: okEntries[0]?.ruleCount ?? 0,
  residualTexts: report.reduce((a, x) => a + (x.texts?.length || 0), 0),
  residualAttrs: report.reduce((a, x) => a + (x.attrs?.length || 0), 0),
  fixedViolations: report.reduce((a, x) => a + (x.fixedViolations || 0), 0),
  entriesWithResidual: report.filter((x) => (x.texts?.length || 0) + (x.attrs?.length || 0) > 0).length,
  note: 'fixed labels = shared chrome / stat labels / buttons / modal actions / mode & count labels; residual CJK = per-template gameplay hints, item names, quiz content (kept as content, not machine-translated)'
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ summary, entries: report }, null, 2));
console.log(`SUMMARY ${summary.status} ${summary.passed}/${summary.total} dict=${summary.dictSize} rules=${summary.ruleCount} residualTexts=${summary.residualTexts} residualAttrs=${summary.residualAttrs} fixedViolations=${summary.fixedViolations}`);
console.log(`wrote ${OUT}`);
if (summary.status !== 'PASS') process.exitCode = 1;
