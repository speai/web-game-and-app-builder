// Beta 界面自动验收（v0.3.0-alpha.1 / 149 模板）：英文模式 / 明暗主题 / 顶栏四控件 / 页脚与法律弹窗 / 移动端布局 + 截图。
// 用法：npm run workbench:build && node scripts/probe-beta-ui.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import { withEdge, openPage, sleep } from '../engines/3d/scripts/studio-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const REPORT_PATH = path.join(REPO, 'docs', 'probes', '2027-01-01-beta-ui-probe.json');
const SHOTS_DIR = path.join(REPO, 'docs', 'probes', 'beta-ui-2027-01-01');
fs.mkdirSync(SHOTS_DIR, { recursive: true });
const out = (name) => path.join(SHOTS_DIR, name);

const server = await preview({
  configFile: path.join(REPO, 'apps', 'workbench', 'vite.config.ts'),
  preview: { host: '127.0.0.1', port: 5189, strictPort: false, open: false },
});
const baseUrl = server.resolvedUrls?.local?.[0] ?? 'http://127.0.0.1:5189/';
const results = [];
const add = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail: String(detail).slice(0, 1200) });
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ` — ${String(detail).slice(0, 260)}` : ''}`);
};

function cjkProbeExpr() {
  return `(() => {
    const re = /[\\u3400-\\u9fff]/;
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const el = n.parentElement;
      if (!el) continue;
      if (el.closest('script,style,noscript,textarea,[hidden]')) continue;
      if (el.closest('#btn-lang')) continue; // 语言切换按钮固定显示「中/EN」，属于控件标识而非待翻译文案
      if (['SCRIPT','STYLE','NOSCRIPT'].includes(el.tagName)) continue;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const txt = (n.nodeValue || '').trim();
      if (txt && re.test(txt)) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        out.push({ tag: el.tagName, cls: el.className && String(el.className).slice(0, 50), text: txt.slice(0, 90) });
      }
    }
    return out.slice(0, 40);
  })()`;
}

const report = { version: 'v0.3.0-alpha.1', checks: results, console: {} };
try {
  await withEdge('forge-beta-probe-', async ({ conn, browser }) => {
    const buckets = { exceptions: [], consoleErrors: [], loadingFailed: [] };
    const page = await openPage(conn, 'about:blank', { width: 1440, height: 900, deviceScaleFactor: 1, buckets });
    await page.goto(baseUrl + '?lang=en');
    await page.waitFor("document.body.dataset.ready === '1' && document.body.dataset.catalogCount === '149'", 25000, 'ready en');
    await sleep(600);
    const enBoot = await page.evalJson(`(() => ({
      lang: document.documentElement.lang,
      theme: document.documentElement.dataset.theme,
      badge: document.querySelector('[data-testid="beta-badge"]')?.textContent,
      footerVersion: document.querySelector('[data-testid="footer-version"]')?.textContent?.trim(),
      footerText: document.querySelector('.footer-fine')?.textContent?.trim(),
      footerRow: document.querySelector('.footer-row')?.innerText.replace(/\\s+/g, ' ').trim(),
      controls: ['btn-fullscreen','btn-sound','btn-theme','btn-lang'].map((id) => { const b = document.getElementById(id); return b ? { id, label: b.getAttribute('aria-label'), state: b.dataset.state || null, text: b.textContent.trim() } : null; }),
      firstCard: document.querySelector('#template-list .tpl-card')?.innerText.replace(/\\s+/g, ' ').trim(),
      stageHead: document.querySelector('#stage-head')?.innerText.replace(/\\s+/g, ' ').trim(),
      inspHead: document.querySelector('#inspector .insp-head')?.innerText.replace(/\\s+/g, ' ').trim(),
      libraryCount: document.querySelector('#library-count')?.textContent,
      footerRect: (() => { const r = document.querySelector('#site-footer').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: r.height }; })(),
      wsRect: (() => { const r = document.querySelector('#workbench-workspace').getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; })(),
      vw: innerWidth, vh: innerHeight,
      overflowX: document.documentElement.scrollWidth > innerWidth + 1,
      topbarScrollW: document.querySelector('.topbar').scrollWidth,
      actionsRight: (() => { const r = document.querySelector('.top-actions').getBoundingClientRect(); return r.right; })(),
      langBtnText: document.querySelector('#btn-lang').textContent,
      previewLangEn: (() => { const s = document.querySelector('#preview-frame')?.srcdoc || ''; return s.includes('"htmlLang":"en"') && s.includes('<html lang="en"'); })(),
    }))()`);
    add('URL ?lang=en 生效：html lang=en / 默认 dark / Beta 徽标英文', enBoot.lang === 'en' && enBoot.theme === 'dark' && enBoot.badge === 'Beta', JSON.stringify(enBoot.controls));
    add('页脚：Beta 测试版版本号 + 英文版权/许可/免责声明 + 链接全英文', /v0\.3\.0-alpha\.1/.test(enBoot.footerVersion) && /^Beta/.test(enBoot.footerVersion) && /MIT · Assets CC BY 4\.0/.test(enBoot.footerRow) && /Beta release provided/.test(enBoot.footerText) && /Terms of Use/.test(enBoot.footerRow) && !/[\u4e00-\u9fff]/.test(enBoot.footerRow + enBoot.footerText), `${enBoot.footerVersion} | ${enBoot.footerRow} | ${enBoot.footerText}`);
    add('顶栏四控件存在且英文标签就绪', enBoot.controls.every((c) => c && c.label && !/[\u4e00-\u9fff]/.test(c.label)), enBoot.controls.map((c) => `${c.id}:${c.label}:${c.state ?? c.text}`).join(' | '));
    add('顶栏在 1440 宽不溢出、语言按钮只显示「中」不被词典误译', enBoot.topbarScrollW <= 1440 && enBoot.actionsRight <= enBoot.vw && enBoot.langBtnText === '中' && !enBoot.overflowX, `topbar=${enBoot.topbarScrollW} actionsRight=${enBoot.actionsRight} langBtn=${JSON.stringify(enBoot.langBtnText)}`);
    add('英文模式 2D 预览/导出来源写入 html lang=en 与 htmlLang=en', enBoot.previewLangEn === true, `previewLangEn=${enBoot.previewLangEn}`);
    add('英文模式首屏：模板标题/舞台/配置均英文', /Number Merge/.test(enBoot.firstCard) && /Number Merge 2D/.test(enBoot.stageHead) && /Configure/.test(enBoot.inspHead), `${enBoot.firstCard} | ${enBoot.stageHead} | ${enBoot.libraryCount}`);
    add('布局：页脚不遮挡工作区且不溢出视口', enBoot.wsRect.bottom <= enBoot.footerRect.top + 1 && enBoot.footerRect.bottom <= enBoot.vh + 1 && !enBoot.overflowX, `ws.bottom=${enBoot.wsRect.bottom} footer.top=${enBoot.footerRect.top} footer.bottom=${enBoot.footerRect.bottom}`);
    const cjkEn = await page.evalJson(cjkProbeExpr());
    add('英文模式工作台可见文本零中文残留', cjkEn.length === 0, JSON.stringify(cjkEn));
    await page.screenshot(out('en-dark-workbench.png'));

    // 英文模式抽屉 + 制作档案弹窗（结构标签）
    await page.evaluate("document.querySelector('#drawer-toggle').click(); true");
    await sleep(500);
    const cjkDrawer = await page.evalJson(cjkProbeExpr());
    add('英文模式生成管线抽屉零中文残留', cjkDrawer.length === 0, JSON.stringify(cjkDrawer));
    await page.evaluate("document.querySelector('#drawer-toggle').click(); true");
    await page.evaluate("document.querySelector('[data-testid=\"open-gamespec\"]').click(); true");
    await sleep(500);
    await page.screenshot(out('en-dark-gamespec.png'));
    const specHead = await page.evalJson(`(() => document.querySelector('#spec-head')?.innerText.replace(/\\s+/g,' ').trim())()`);
    add('英文模式制作档案弹窗：标题与统计为英文', /Production Record · Number Merge/.test(specHead) && /verified nodes/.test(specHead), specHead?.slice(0, 200));
    await page.evaluate("document.querySelector('#spec-close').click(); true");

    // 主题切换
    await page.evaluate("document.querySelector('#btn-theme').click(); true");
    await sleep(400);
    const lightState = await page.evalJson(`(() => ({ theme: document.documentElement.dataset.theme, label: document.querySelector('#btn-theme').getAttribute('aria-label'), bg: getComputedStyle(document.body).backgroundColor, topBg: getComputedStyle(document.querySelector('.topbar')).backgroundImage }))()`);
    add('明暗切换：进入浅色主题并更新按钮文案', lightState.theme === 'light' && /dark theme/i.test(lightState.label), JSON.stringify(lightState));
    await page.screenshot(out('en-light-workbench.png'));

    // 声音开关
    const soundBefore = await page.evalJson(`(() => ({ pressed: document.querySelector('#btn-sound').getAttribute('aria-pressed'), state: document.querySelector('#btn-sound').dataset.state }))()`);
    await page.evaluate("document.querySelector('#btn-sound').click(); true");
    await sleep(200);
    const soundAfter = await page.evalJson(`(() => ({ pressed: document.querySelector('#btn-sound').getAttribute('aria-pressed'), state: document.querySelector('#btn-sound').dataset.state, label: document.querySelector('#btn-sound').getAttribute('aria-label') }))()`);
    await page.evaluate("document.querySelector('#btn-sound').click(); true");
    await sleep(200);
    const soundOn = await page.evalJson(`(() => ({ pressed: document.querySelector('#btn-sound').getAttribute('aria-pressed'), state: document.querySelector('#btn-sound').dataset.state }))()`);
    add('声音开关：开 → 关 → 开，状态与文案同步', soundBefore.state === 'on' && soundAfter.state === 'off' && soundAfter.pressed === 'false' && /off/i.test(soundAfter.label) && soundOn.state === 'on', `${soundBefore.state} → ${soundAfter.state} (${soundAfter.label}) → ${soundOn.state}`);

    // 全屏（无头环境可能拒绝，无异常即可）
    await page.evaluate("document.querySelector('#btn-fullscreen').click(); true");
    await sleep(500);
    const fsState = await page.evalJson(`(() => ({ fs: !!document.fullscreenElement, pressed: document.querySelector('#btn-fullscreen').getAttribute('aria-pressed'), toast: document.querySelector('#toast').hidden ? '' : document.querySelector('#toast').textContent }))()`);
    if (fsState.fs) {
      await page.evaluate("document.querySelector('#btn-fullscreen').click(); true");
      await sleep(300);
    }
    add('全屏按钮触发 requestFullscreen 且无未捕获异常', fsState.fs || /fullscreen/i.test(fsState.toast || ''), JSON.stringify(fsState));

    // 法律弹窗（英文，零中文残留）
    await page.evaluate("document.querySelector('[data-legal=\"terms\"]').click(); true");
    await page.waitFor("!document.querySelector('#legal-modal').hidden", 3000, 'legal open');
    await sleep(200);
    const legalEn = await page.evalJson(`(() => { const b = document.querySelector('#legal-body'); const raw = b?.innerText || ''; return { title: document.querySelector('#legal-head h2')?.textContent, text: raw.slice(0, 320), cjk: /[\\u4e00-\\u9fff]/.test(raw) }; })()`);
    add('英文法律弹窗：使用条款打开且全英文（无中文品牌名残留）', /Terms of Use/.test(legalEn.title) && legalEn.cjk === false && /browser-based/.test(legalEn.text), legalEn.title);
    await page.screenshot(out('en-light-legal.png'));
    for (const kind of ['privacy', 'disclaimer', 'copyright']) {
      await page.evaluate(`(() => { document.querySelector('#legal-close').click(); document.querySelector('[data-legal="${kind}"]').click(); return true; })()`);
      await sleep(200);
      const t = await page.evalJson(`(() => { const b=document.querySelector('#legal-body'); const raw=b?.innerText || ''; return { title: document.querySelector('#legal-head h2')?.textContent, cjk: /[\\u4e00-\\u9fff]/.test(raw), len: raw.length }; })()`);
      add(`英文法律弹窗：${kind} 全英文且有正文`, t.cjk === false && t.len > 200, `${t.title} (${t.len})`);
    }
    await page.evaluate("document.querySelector('#legal-close').click(); true");

    // 英文模式 · 3D 模板界面（新 IA：游戏标签内左侧 runtime 筛选）
    await page.evaluate("document.querySelector('.kind-tab[data-kind=\"games\"]').click(); document.querySelector('#primary-filter [data-runtime=\"3d\"]').click(); true");
    await sleep(300);
    await page.evaluate("document.querySelector('.tpl-card[data-entry-id=\"3d:lane-runner\"]').click(); true");
    await page.waitFor("document.body.dataset.previewState === 'ready' && document.activeElement !== null", 20000, '3d ready en');
    await sleep(800);
    const cjk3d = await page.evalJson(cjkProbeExpr());
    add('英文模式 3D 模板可见界面零中文残留', cjk3d.length === 0, JSON.stringify(cjk3d));
    const d3Info = await page.evalJson(`(() => { const f = document.querySelector('#preview-frame'); let frameText=''; try { frameText = f?.contentDocument?.body?.innerText?.slice(0,400) || ''; } catch(e) {} return { stage: document.querySelector('#stage-head')?.innerText.replace(/\\s+/g,' ').trim(), insp: document.querySelector('#inspector')?.innerText.replace(/\\s+/g,' ').trim().slice(0,260), frameText }; })()`);
    report.d3Preview = d3Info;
    await page.screenshot(out('en-light-3d.png'));
    // 切回 2D
    await page.evaluate("document.querySelector('#primary-filter [data-runtime=\"all\"]').click(); true");
    await sleep(300);
    await page.evaluate("document.querySelector('.tpl-card[data-entry-id=\"2d:2048\"]').click(); true");
    await page.waitFor("document.body.dataset.previewState === 'ready'", 15000, '2d back');
    await sleep(300);

    // 素材工坊（英文 · 浅色）
    await page.evaluate("document.querySelector('.mode-tab[data-mode=\"assets\"]').click(); true");
    await page.waitFor("document.body.dataset.afState === 'ready' && document.querySelectorAll('#af-grid .af-card').length > 0", 15000, 'af ready en');
    await sleep(400);
    const afBoot = await page.evalJson(`(() => ({ count: document.querySelector('#af-count')?.textContent, head: document.querySelector('#af-head')?.innerText.replace(/\\s+/g,' ').trim(), firstCard: document.querySelector('#af-grid .af-card')?.innerText.replace(/\\s+/g,' ').trim(), filters: document.querySelector('#af-filters')?.innerText.replace(/\\s+/g,' ').trim().slice(0, 220) }))()`);
    await page.evaluate("document.querySelector('#af-grid .af-card').click(); true");
    await sleep(300);
    const cjkAf = await page.evalJson(cjkProbeExpr());
    add('英文素材工坊：标题/筛选/卡片英文且可见文本零中文残留', cjkAf.length === 0 && /Standalone asset library/.test(afBoot.head) && /assets/.test(afBoot.count), `${afBoot.count} | ${afBoot.firstCard} | ${JSON.stringify(cjkAf)}`);
    const afInsp = await page.evalJson(`(() => ({ text: document.querySelector('#af-inspector')?.innerText.replace(/\\s+/g,' ').trim().slice(0, 260), attrib: document.querySelector('#af-attribution')?.value || '', cjk: /[\\u4e00-\\u9fff]/.test(document.querySelector('#af-attribution')?.value || '') }))()`);
    add('英文素材详情：英文摘要 / 英文署名可复制无中文', afInsp.cjk === false && /CC BY 4\.0/.test(afInsp.attrib) && /SpecForge Contributors/.test(afInsp.attrib), afInsp.attrib.slice(0, 220));
    await page.screenshot(out('en-light-assets.png'));

    // 素材工坊 · 视频（英文标题）
    await page.evaluate("document.querySelector('[data-af-filter=\"type\"][data-af-value=\"video\"]').click(); true");
    await sleep(500);
    await page.evaluate("document.querySelector('#af-grid .af-card').click(); true");
    await sleep(400);
    const cjkVid = await page.evalJson(cjkProbeExpr());
    add('英文素材工坊：过场视频筛选与详情零中文残留', cjkVid.length === 0, JSON.stringify(cjkVid));
    await page.screenshot(out('en-light-assets-video.png'));

    // 切回中文（reload）
    await page.evaluate("document.querySelector('.mode-tab[data-mode=\"workbench\"]').click(); document.querySelector('#btn-lang').click(); true");
    await sleep(1500);
    await page.waitFor("document.body.dataset.ready === '1'", 15000, 'ready zh again');
    const zhState = await page.evalJson(`(() => ({ lang: document.documentElement.lang, theme: document.documentElement.dataset.theme, btn: document.querySelector('#btn-lang')?.textContent, badge: document.querySelector('[data-testid=\"beta-badge\"]')?.textContent, footer: document.querySelector('[data-testid=\"footer-version\"]')?.textContent?.trim(), stage: document.querySelector('#stage-head')?.innerText.replace(/\\s+/g,' ').trim() }))()`);
    add('切回中文：lang=zh-CN / 保留浅色主题 / 中文界面恢复', zhState.lang === 'zh-CN' && zhState.theme === 'light' && zhState.btn === 'EN' && zhState.badge === 'Beta 测试版' && zhState.stage.includes('数字合并'), JSON.stringify(zhState));
    await page.evaluate("document.querySelector('[data-legal=\"disclaimer\"]').click(); true");
    await sleep(300);
    const legalZh = await page.evalJson(`(() => ({ title: document.querySelector('#legal-head h2')?.textContent, body: document.querySelector('#legal-body')?.innerText.slice(0, 120) }))()`);
    add('中文法律弹窗：免责声明打开', /免责声明/.test(legalZh.title) && /按“现状”提供/.test(legalZh.body), legalZh.title);
    await page.evaluate("document.querySelector('#legal-close').click(); true");

    // 移动端 390×844（英文 · 浅色）
    const m = await openPage(conn, 'about:blank', { width: 390, height: 844, deviceScaleFactor: 1, buckets });
    await m.goto(baseUrl + '?lang=en');
    await m.waitFor("document.body.dataset.ready === '1'", 20000, 'mobile ready');
    await sleep(500);
    const mTheme0 = await m.evaluate("document.documentElement.dataset.theme");
    if (mTheme0 !== 'light') await m.evaluate("document.querySelector('#btn-theme').click(); true");
    await m.evaluate("window.scrollTo(0, 0); true");
    await sleep(400);
    const mob = await m.evalJson(`(() => ({
      scrollY: window.scrollY,
      vw: innerWidth, scrollW: document.documentElement.scrollWidth, bodyW: document.body.scrollWidth,
      footer: (() => { const r = document.querySelector('#site-footer').getBoundingClientRect(); return { top: r.top, h: r.height, w: r.width }; })(),
      topbarH: document.querySelector('.topbar').getBoundingClientRect().height,
      topbarW: document.querySelector('.topbar').scrollWidth,
      actionsRect: (() => { const r = document.querySelector('.top-actions').getBoundingClientRect(); return { top: r.top, left: r.left, right: r.right, w: r.width }; })(),
      brandRect: (() => { const r = document.querySelector('.brand').getBoundingClientRect(); return { top: r.top, right: r.right, w: r.width }; })(),
      betaVisible: (() => { const el = document.querySelector('[data-testid="beta-badge"]'); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; })(),
      theme: document.documentElement.dataset.theme,
    }))()`);
    add('移动端 390×844：加载不跳到底部 / 无横向溢出 / 顶栏工具与品牌不重叠 / 页脚可见', mob.scrollY === 0 && mob.scrollW <= mob.vw + 1 && mob.topbarW <= mob.vw + 1 && mob.actionsRect.right <= mob.vw + 1 && mob.brandRect.right <= mob.actionsRect.left && mob.footer.w <= mob.vw + 1 && mob.theme === 'light' && mob.betaVisible && mob.topbarH <= 200, JSON.stringify(mob));
    await m.screenshot(out('en-light-mobile.png'));

    report.console = { exceptions: buckets.exceptions.length, consoleErrors: buckets.consoleErrors.length, loadingFailed: buckets.loadingFailed.length, samples: buckets.exceptions.concat(buckets.consoleErrors).slice(0, 5) };
    add('全程零未捕获异常 / 零控制台错误', buckets.exceptions.length === 0 && buckets.consoleErrors.length === 0, JSON.stringify(report.console));
  });
} catch (err) {
  console.error('[beta-probe] FAILED', err);
  report.error = String(err?.stack || err);
} finally {
  await server.close();
}
report.passed = results.filter((r) => r.ok).length;
report.total = results.length;
fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));
console.log(`\n[probe-beta-ui] ${report.passed}/${report.total} → ${path.relative(REPO, REPORT_PATH)}`);
process.exit(report.passed === report.total && !report.error ? 0 : 1);
