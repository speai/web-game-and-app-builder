// 线上站点复验（v0.7.0）：英文模式 / 203 模板 / 应用标签 60 个（含奇趣实验室货架）/ 3D 英文预览 / 0 中文残留。
// 用法：SITE_URL=https://forge.specul.com/ node scripts/probe-live-beta.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withEdge, openPage, sleep } from '../engines/3d/scripts/studio-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const SITE = (process.env.SITE_URL || 'https://forge.specul.com/').replace(/\/?$/, '/');
const REPORT_PATH = path.join(REPO, 'docs', 'probes', '2027-01-01-live-beta-v0.7.0.json');
const SHOT_PATH = path.join(REPO, 'docs', 'probes', 'live-3d-en-v0.7.0.png');
const reCjk = /[\u3400-\u9fff]/;

const result = { site: SITE, version: 'v0.7.0', checks: [], console: {} };
const add = (name, ok, detail = '') => {
  result.checks.push({ name, ok: !!ok, detail: String(detail).slice(0, 1200) });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ` — ${String(detail).slice(0, 260)}` : ''}`);
};

await withEdge('specforge-live-beta-', async ({ conn }) => {
  const buckets = { exceptions: [], consoleErrors: [], loadingFailed: [] };
  const page = await openPage(conn, 'about:blank', { width: 1440, height: 900, deviceScaleFactor: 1, buckets });
  await page.goto(SITE + '?lang=en');
  await page.waitFor("document.body.dataset.ready === '1' && document.body.dataset.catalogCount === '203'", 30000, 'live ready en');
  await sleep(700);
  const boot = await page.evalJson(`(() => ({
    lang: document.documentElement.lang,
    badge: document.querySelector('[data-testid="beta-badge"]')?.textContent,
    version: document.querySelector('[data-testid="footer-version"]')?.textContent?.trim(),
    footer: document.querySelector('.footer-row')?.innerText.replace(/\\s+/g, ' ').trim(),
    controls: ['btn-fullscreen','btn-sound','btn-theme','btn-lang'].map((id) => { const b = document.getElementById(id); return b ? { id, label: b.getAttribute('aria-label'), state: b.dataset.state || null, text: b.textContent.trim() } : null; }),
    kindTabs: [...document.querySelectorAll('.kind-tab')].map((b) => ({ kind: b.dataset.kind, text: b.textContent.replace(/\\s+/g, ' ').trim(), hidden: b.hidden })),
    script: [...document.scripts].map((s) => s.src).filter((s) => s.includes('/assets/index-')),
  }))()`);
  add('线上英文启动：html lang=en / Beta 徽标 / v0.7.0 页脚', boot.lang === 'en' && boot.badge === 'Beta' && /v0\.7\.0/.test(boot.version || '') && /Terms of Use/.test(boot.footer || ''), `${boot.badge} | ${boot.version} | ${boot.script.join(',')}`);
  add('顶栏四控件英文标签就绪', boot.controls.every((c) => c && c.label && !reCjk.test(c.label)), boot.controls.map((c) => `${c.id}:${c.label}`).join(' | '));
  add('一级标签：Games 143 / Apps 60', boot.kindTabs.length === 2 && /Games/.test(boot.kindTabs[0].text) && /143/.test(boot.kindTabs[0].text) && /Apps/.test(boot.kindTabs[1].text) && /60/.test(boot.kindTabs[1].text) && !boot.kindTabs[0].hidden && !boot.kindTabs[1].hidden, JSON.stringify(boot.kindTabs));

  // 应用标签：60 个应用预览卡片可见 + 10 家族 + 奇趣实验室货架 12 招牌
  await page.evaluate("document.querySelector('.kind-tab[data-kind=\"apps\"]').click(); true");
  await sleep(500);
  const apps = await page.evalJson(`(() => ({
    count: document.querySelector('#library-count')?.textContent,
    cards: [...document.querySelectorAll('#template-list .tpl-card')].map((c) => c.dataset.entryId),
    primary: [...document.querySelectorAll('#primary-filter .primary-chip')].map((b) => b.textContent.replace(/\\s+/g, ' ').trim()),
    shelf: document.querySelectorAll('#curio-shelf .shelf-card').length,
    total: document.body.dataset.webCount || '',
  }))()`);
  add('线上应用标签：60 个 Web 应用 + 11 个一级分类（全应用 + 10 family）', apps.cards.length === 60 && apps.cards.every((id) => id.startsWith('web:')) && apps.primary.length === 11, `${apps.count} | primary=${apps.primary.join(' / ')}`);
  add('线上奇趣实验室货架可见（≥12 个招牌入口）', apps.shelf >= 12, `shelf=${apps.shelf}`);

  // 游戏 3D 英文预览
  await page.evaluate("document.querySelector('.kind-tab[data-kind=\"games\"]').click(); document.querySelector('#primary-filter [data-runtime=\"3d\"]').click(); true");
  await sleep(400);
  await page.evaluate("document.querySelector('.tpl-card[data-entry-id=\"3d:lane-runner\"]').click(); true");
  await page.waitFor("document.body.dataset.previewState === 'ready' && document.activeElement !== null", 30000, 'live 3d ready');
  await sleep(1200);
  const info = await page.evalJson(`(() => {
    const f = document.querySelector('#preview-frame');
    let frameText = '';
    try { frameText = f?.contentDocument?.body?.innerText?.slice(0, 500) || ''; } catch (e) {}
    const cjk = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const el = n.parentElement;
      if (!el || el.closest('script,style,noscript,textarea,[hidden],#btn-lang')) continue;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const txt = (n.nodeValue || '').trim();
      if (txt && ${reCjk}.test(txt)) { const r = el.getBoundingClientRect(); if (r.width || r.height) cjk.push({ cls: String(el.className).slice(0, 40), text: txt.slice(0, 80) }); }
    }
    return { frameText, cjk: cjk.slice(0, 20), frameLang: f?.contentDocument?.documentElement?.lang || '', script: [...document.scripts].map(s => s.src).filter(s => s.includes('/assets/index-')) };
  })()`);
  await page.screenshot(SHOT_PATH);
  const okFrame = info.frameText.includes('CHOOSE A MODE') && info.frameText.includes('LANE DASH · v0.19.0') && !info.frameText.includes('车道疾跑') && !info.frameText.includes('选择模式');
  add('线上英文 3D 预览：LANE DASH · v0.19.0 / CHOOSE A MODE 全英文', okFrame, `lang=${info.frameLang} | ${info.frameText.slice(0, 160)}`);
  add('线上英文 3D 页面可见文本 0 中文残留', info.cjk.length === 0, JSON.stringify(info.cjk));
  result.console = { exceptions: buckets.exceptions.length, consoleErrors: buckets.consoleErrors.length, loadingFailed: buckets.loadingFailed.length };
  add('线上全程零未捕获异常 / 零控制台错误', buckets.exceptions.length === 0 && buckets.consoleErrors.length === 0, JSON.stringify(result.console));
}, { timeoutMs: 120000 });

result.passed = result.checks.filter((c) => c.ok).length;
result.total = result.checks.length;
fs.writeFileSync(REPORT_PATH, JSON.stringify(result, null, 2));
console.log(`\n[probe-live-beta] ${result.passed}/${result.total} → ${path.relative(REPO, REPORT_PATH)}`);
process.exit(result.passed === result.total ? 0 : 1);
