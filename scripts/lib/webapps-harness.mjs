// SpecForge Web 应用探针 2.0 —— 48 个 Curio 应用的通用 harness。
// 数据驱动：读取 scripts/probes/webapps/<slug>.mjs 契约，逐项验证：
// 预览基线 / 主流程 / 存储 / 分享 / 音频 / 文件导入 / 全部导出物字节级验真 /
// 主题切换 / single+PWA+static 三种导出 / PWA 可安装性+离线+减弱动效+真实触控 /
// 英文模式 0 中文残留（cjkContent 应用只放行应用内容）/ 离线单文件三视口 / 0 异常。
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const CJK_RE = /[\u3400-\u9fff]/;

export async function loadCurioContracts(repoRoot) {
  const dir = path.join(repoRoot, 'scripts', 'probes', 'webapps');
  const files = (await fsp.readdir(dir)).filter((f) => f.endsWith('.mjs')).sort();
  const catalog = JSON.parse(await fsp.readFile(path.join(repoRoot, 'catalog', 'catalog.json'), 'utf8'));
  const order = new Map();
  for (const e of catalog.entries) if (e.engine === 'web' && e.curioType) order.set(e.slug, order.size);
  const out = [];
  for (const f of files) {
    const mod = await import(pathToFileURL(path.join(dir, f)).href);
    out.push(mod.default);
  }
  out.sort((a, b) => (order.get(a.slug) ?? 999) - (order.get(b.slug) ?? 999));
  return out;
}

function htmlMarker(selector) {
  if (selector.startsWith('#')) return `id="${selector.slice(1)}"`;
  if (selector.startsWith('.')) return `class="${selector.slice(1)}`;
  return selector;
}

function validateBytes(kind, buf, name) {
  const info = { kind, name, bytes: buf.length };
  if (kind === 'png') {
    const sig = buf.length > 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a;
    const w = sig ? buf.readUInt32BE(16) : 0;
    const h = sig ? buf.readUInt32BE(20) : 0;
    Object.assign(info, { sig, w, h });
    return { ok: sig && w >= 64 && h >= 64 && buf.length > 800, detail: `${name} ${(buf.length / 1024).toFixed(1)}KB ${w}×${h}` };
  }
  if (kind === 'svg') {
    const txt = buf.toString('utf8');
    const ok = /<svg[\s>]/i.test(txt) && /<\/svg>/i.test(txt) && /(viewBox|width)\s*=/.test(txt) && txt.length > 300;
    return { ok, detail: `${name} ${(buf.length / 1024).toFixed(1)}KB ${ok ? 'svg' : 'invalid'}` };
  }
  if (kind === 'wav') {
    const riff = buf.length > 44 && buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WAVE';
    let peak = 0;
    if (riff) for (let i = 44; i + 1 < buf.length; i += 2) peak = Math.max(peak, Math.abs(buf.readInt16LE(i)));
    const sr = riff ? buf.readUInt32LE(24) : 0;
    const dataBytes = riff ? buf.readUInt32LE(40) : 0;
    Object.assign(info, { riff, peak, sr, dataBytes });
    return { ok: riff && peak > 0 && dataBytes > 800 && sr > 0, detail: `${name} ${(buf.length / 1024).toFixed(1)}KB sr=${sr} data=${dataBytes}B peak=${peak}` };
  }
  if (kind === 'webm') {
    const ebml = buf.length > 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    Object.assign(info, { ebml });
    return { ok: ebml && buf.length > 20 * 1024, detail: `${name} ${(buf.length / 1024).toFixed(1)}KB ebml=${ebml}` };
  }
  if (kind === 'midi') {
    const hdr = buf.length > 14 && buf.subarray(0, 4).toString('latin1') === 'MThd';
    const format = hdr ? buf.readUInt16BE(8) : -1;
    const tracks = hdr ? buf.readUInt16BE(10) : 0;
    const division = hdr ? buf.readUInt16BE(12) : 0;
    Object.assign(info, { hdr, format, tracks, division });
    return { ok: hdr && tracks >= 1 && division > 0 && buf.length > 20, detail: `${name} ${(buf.length / 1024).toFixed(1)}KB tracks=${tracks} division=${division}` };
  }
  if (kind === 'csv') {
    const bom = buf.length > 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
    const txt = buf.toString('utf8').replace(/^\uFEFF/, '');
    const lines = txt.split(/\r?\n/).filter(Boolean);
    const header = lines[0] || '';
    const ok = bom && lines.length >= 2 && (header.includes(',') || header.includes('"')) && lines.every((l) => l.length > 0);
    Object.assign(info, { bom, lines: lines.length, header: header.slice(0, 120) });
    return { ok, detail: `${name} ${lines.length} 行 · BOM=${bom} · 表头 ${header.slice(0, 60)}` };
  }
  if (kind === 'json') {
    let obj = null;
    let err = '';
    try { obj = JSON.parse(buf.toString('utf8').replace(/^\uFEFF/, '')); } catch (e) { err = String(e).slice(0, 80); }
    const isObj = obj && typeof obj === 'object' && !Array.isArray(obj);
    const schema = isObj && obj.schemaVersion === 1;
    Object.assign(info, { parsed: !!obj, isObj, schema, keys: isObj ? Object.keys(obj).slice(0, 8) : [], err });
    return { ok: !!obj && isObj && schema, detail: `${name} ${(buf.length / 1024).toFixed(1)}KB keys=${info.keys.join(',')} schemaVersion=${isObj ? obj.schemaVersion : '-'}` };
  }
  if (kind === 'pdf') {
    const head = buf.subarray(0, 8).toString('latin1');
    const txt = buf.toString('latin1');
    const ok = head.startsWith('%PDF-') && txt.includes('%%EOF') && txt.includes('/Type /Page') && buf.length > 6000;
    Object.assign(info, { pdf: head.startsWith('%PDF-'), eof: txt.includes('%%EOF') });
    return { ok, detail: `${name} ${(buf.length / 1024).toFixed(1)}KB ${head.slice(0, 8)}` };
  }
  return { ok: false, detail: `未知导出类型 ${kind}` };
}

const IMPORTS = {
  'ink-observatory': {
    name: 'ink-recipe.json', mime: 'application/json', badName: 'broken.json', badMime: 'application/json', badContent: '{not valid json',
    content: JSON.stringify({ color: '#ff3366', viscosity: 'thick', drops: 9, particles: [[0.2, 0.3, 120], [0.6, 0.7, 240], [0.4, 0.5, 60]] }),
  },
  'paper-theater': {
    name: 'paper-scene.json', mime: 'application/json', badName: 'broken.json', badMime: 'application/json', badContent: '{broken',
    content: JSON.stringify({ title: 'Imported Play', duration: 6, actors: [{ x: 0.3, y: 0.5, r: 0, shape: 1, label: 'A' }, { x: 0.62, y: 0.52, r: 0, shape: 2, label: 'B' }], paper: 'cream', curtain: 'crimson' }),
  },
  'word-aquarium': {
    name: 'words.txt', mime: 'text/plain', badName: '', badMime: '', badContent: '',
    content: 'alpha\nbeta\ngamma\ndelta',
  },
};

async function waitNewDownload(ctx, slug, selector, timeoutMs = 35000) {
  const { page, dlDir, waitDownload, sleep } = ctx;
  const clickInfo = await page.evaluate(`(() => { const d = document.querySelector('#preview-frame').contentDocument; d.body.dataset.lastDownload = ''; const el = d.querySelector(${JSON.stringify(selector)}); if (!el) return { error: 'missing selector' }; el.click(); return { ok: true }; })()`);
  if (clickInfo?.error) return { error: clickInfo.error };
  let fileName = '';
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    fileName = await page.evaluate("document.querySelector('#preview-frame').contentDocument.body.dataset.lastDownload || ''");
    if (fileName) break;
    await sleep(180);
  }
  if (!fileName) return { error: `未触发下载（${selector}）` };
  try {
    const filePath = await waitDownload(dlDir, fileName, timeoutMs);
    const buf = await fsp.readFile(filePath);
    return { fileName, buf };
  } catch (e) {
    return { error: String(e).slice(0, 260) };
  }
}

export async function runCurioApp(ctx, contract) {
  const { page, appPage, conn, baseUrl, shotsDir, add, report, openPage, unzip, sleep, buckets, appBuckets, dlDir } = ctx;
  const slug = contract.slug;
  const id = `web:${slug}`;
  const entry = { slug, title: contract.title, enTitle: contract.titleEn, capabilities: contract.exports.map((e) => e.cap) };
  report.apps[slug] = entry;
  const markerHtml = htmlMarker(contract.marker);
  const zhUrl = `${baseUrl}?lang=zh&tab=apps&app=${encodeURIComponent(id)}`;
  const readyExpr = `document.body.dataset.ready === '1' && document.body.dataset.selectedId === '${id}' && document.body.dataset.previewState === 'ready'`;

  buckets.exceptions.length = 0;
  buckets.consoleErrors.length = 0;
  // 清空下载目录，避免旧文件干扰
  for (const f of await fsp.readdir(dlDir).catch(() => [])) await fsp.rm(path.join(dlDir, f), { recursive: true, force: true }).catch(() => {});

  try {
    console.log(`\n=== curio/${slug} (${contract.title} / ${contract.titleEn}) ===`);
    // 让工作台 target 处于前台：后台标签页的 rAF 会被浏览器节流，MediaRecorder 画布录制需要真实帧
    await page.s('Page.bringToFront').catch(() => {});
    await page.goto(zhUrl);
    await page.waitFor(`document.documentElement.lang === 'zh-CN' && ${readyExpr}`, 25000, `${slug} preview ready`);
    await page.evaluate("Object.keys(localStorage).filter((k) => k.startsWith('sfweb:')).forEach((k) => localStorage.removeItem(k)); localStorage.removeItem('specforge:workbench:v1'); true");
    await page.goto(zhUrl);
    await page.waitFor(`document.documentElement.lang === 'zh-CN' && ${readyExpr}`, 25000, `${slug} preview ready clean`);

    // 1. 预览基线
    const base = await page.evalJson(`(() => {
      const f = document.querySelector('#preview-frame');
      const s = f.srcdoc || '';
      const d = f.contentDocument;
      const w = f.contentWindow;
      const buttons = Array.from(d.querySelectorAll('button'));
      const badBtn = buttons.filter((b) => !(b.textContent || '').trim() && !b.getAttribute('aria-label') && !b.getAttribute('title')).length;
      const fields = Array.from(d.querySelectorAll('input, select, textarea'));
      const badField = fields.filter((el) => el.type !== 'hidden' && !(el.getAttribute('aria-label') || el.getAttribute('title') || (el.id && d.querySelector('label[for="' + el.id + '"]')) || el.closest('label'))).length;
      const swatches = Array.from(document.querySelectorAll('#inspector [data-theme-id]')).map((b) => b.dataset.themeId);
      const cv = d.querySelector('canvas');
      return {
        kind: document.body.dataset.kind, selected: document.body.dataset.selectedId,
        previewState: document.body.dataset.previewState, srcdocLen: s.length,
        title: d.title, lang: d.documentElement.lang, h1: d.querySelectorAll('h1').length,
        bodyLen: d.body.innerText.replace(/\\s+/g, ' ').trim().length,
        overflow: { iw: w.innerWidth, ih: w.innerHeight, sw: d.documentElement.scrollWidth },
        credit: d.querySelector('.sf-credit')?.textContent?.trim() || '',
        remote: /<script[^>]+src\\s*=\\s*["']https?:|<link[^>]+href\\s*=\\s*["']https?:|@import\\s+(?:url\\()?["']?https?:|fetch\\(\\s*["']https?:|url\\(\\s*["']?https?:/i.test(s),
        badBtn, badField, buttons: buttons.length, fields: fields.length,
        skip: !!d.querySelector('a.skip-link, [href="#main"], [class*="skip"]'),
        themeSwatches: swatches,
        marker: !!d.querySelector(${JSON.stringify(contract.marker)}),
        canvas: cv ? { w: cv.width, h: cv.height, cssW: Math.round(cv.getBoundingClientRect().width), cssH: Math.round(cv.getBoundingClientRect().height) } : null,
      };
    })()`);
    entry.preview = base;
    add(`${slug} 预览基线：应用标签选中、srcdoc ${(base.srcdocLen / 1024).toFixed(1)}KB、同源渲染、无横向溢出、零远程引用、无障碍、3 主题、署名、主容器与主控件存在`,
      base.kind === 'apps' && base.selected === id && base.previewState === 'ready' && base.srcdocLen >= 6000 && base.bodyLen > 60 && base.overflow.sw <= base.overflow.iw + 1 && base.remote === false && base.badBtn === 0 && base.badField === 0 && base.skip === true && base.h1 === 1 && base.credit.includes('SpecForge') && base.themeSwatches.length === 3 && base.marker === true,
      `lang=${base.lang} title=${base.title} h1=${base.h1} btns=${base.buttons} fields=${base.fields} iw=${base.overflow.iw} sw=${base.overflow.sw} canvas=${JSON.stringify(base.canvas)} remote=${base.remote} badBtn=${base.badBtn} badField=${base.badField}`);
    await page.screenshot(path.join(shotsDir, `${slug}-zh.png`));

    // 2. 主流程：点主按钮，状态快照必须变化
    const inter = await page.evaluate(`(async () => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const f = document.querySelector('#preview-frame'); const d = f.contentDocument; const w = f.contentWindow;
      const btn = d.querySelector(${JSON.stringify(contract.primary)});
      if (!btn) return { error: 'missing primary' };
      const status0 = d.querySelector('#status')?.textContent?.trim() || '';
      const before = JSON.stringify(w.__sfApp ? w.__sfApp.snapshot() : null);
      btn.click();
      await sleep(420);
      const after = JSON.stringify(w.__sfApp ? w.__sfApp.snapshot() : null);
      return {
        btnText: btn.textContent.replace(/\\s+/g, ' ').trim().slice(0, 60),
        before, after, changed: before !== after,
        status0, status1: d.querySelector('#status')?.textContent?.trim() || '',
        audio: d.body.dataset.audio || '',
        saved: d.body.dataset.saved || '',
        stored: Object.keys(w.localStorage).filter((k) => k.startsWith('sfweb:${slug}:')).sort(),
      };
    })()`, { awaitPromise: true });
    entry.interaction = inter;
    add(`${slug} 主流程：点击主按钮「${inter.btnText || '?'}」后状态快照变化（${String(inter.before).slice(0, 70)} → ${String(inter.after).slice(0, 70)}）`,
      !inter.error && inter.changed === true && (inter.status1.length > 0 || inter.status0.length > 0),
      `error=${inter.error || '-'} status="${inter.status1}" audio=${inter.audio} saved=${inter.saved} stored=${(inter.stored || []).length}`);

    if (contract.audio) {
      const audioOk = inter.audio === '1';
      add(`${slug} 声音能力：主流程手势后 WebAudio 真实发声（body.dataset.audio=1）`, audioOk, `audio=${inter.audio} btn=${inter.btnText}`);
    }
    if (contract.storage) {
      const keys = inter.stored || [];
      entry.storage = keys;
      add(`${slug} 本地存储：真实交互后写入 sfweb:${slug}: 命名空间（${keys.length} 个键）`, keys.length >= 1, keys.join(', ').slice(0, 240));
    }

    // 3. 分享链接
    if (contract.share) {
      const share = await page.evaluate(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const f = document.querySelector('#preview-frame'); const d = f.contentDocument; const w = f.contentWindow;
        const el = d.querySelector('[data-share]');
        if (!el) return { error: 'missing [data-share]' };
        el.click(); await sleep(320);
        const hash = w.location.hash || (w.__sfApp && w.__sfApp.lastShareHash) || '';
        let payload = null;
        try { payload = JSON.parse(decodeURIComponent(escape(atob(hash.slice(3))))); } catch (e) { payload = null; }
        return { hashLen: hash.length, shared: d.body.dataset.shared || '', toast: d.querySelector('#sfToast')?.textContent?.trim() || '', payloadKeys: payload && typeof payload === 'object' ? Object.keys(payload) : [] };
      })()`, { awaitPromise: true });
      entry.share = share;
      add(`${slug} 分享链接：点击分享生成 #s= 载荷并写入历史、提示“分享链接已复制”`,
        !share.error && share.shared === '1' && share.hashLen > 6 && /分享链接已复制|Share link copied/.test(share.toast || ''),
        `shared=${share.shared} hashLen=${share.hashLen} toast="${share.toast}" keys=${(share.payloadKeys || []).join(',')}`);
    }

    // 4. 文件导入（json-import / file-import）
    for (const ex of contract.exports.filter((e) => e.kind === 'file-json' || e.kind === 'file')) {
      const spec = IMPORTS[slug];
      if (!spec) {
        add(`${slug} 文件导入：缺少 ${ex.kind} 导入测试夹具`, false, ex.sel);
        continue;
      }
      const imp = await page.evaluate(`(async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
        const f = document.querySelector('#preview-frame'); const d = f.contentDocument; const w = f.contentWindow;
        const input = d.querySelector(${JSON.stringify(ex.sel)});
        if (!input) return { error: 'missing input' };
        const before = JSON.stringify(w.__sfApp.snapshot());
        const dt = new w.DataTransfer();
        dt.items.add(new w.File([${JSON.stringify(spec.content)}], ${JSON.stringify(spec.name)}, { type: ${JSON.stringify(spec.mime)} }));
        input.files = dt.files;
        input.dispatchEvent(new w.Event('change', { bubbles: true }));
        await sleep(450);
        const after = JSON.stringify(w.__sfApp.snapshot());
        const toast = d.querySelector('#sfToast')?.textContent?.trim() || '';
        const status = d.querySelector('#status')?.textContent?.trim() || '';
        // 非法文件容错（仅 JSON 导入）
        let badToast = '', badOk = null;
        if (${JSON.stringify(Boolean(spec.badName))}) {
          const dt2 = new w.DataTransfer();
          dt2.items.add(new w.File([${JSON.stringify(spec.badContent)}], ${JSON.stringify(spec.badName)}, { type: ${JSON.stringify(spec.badMime)} }));
          input.files = dt2.files;
          input.dispatchEvent(new w.Event('change', { bubbles: true }));
          await sleep(350);
          badToast = d.querySelector('#sfToast')?.textContent?.trim() || '';
          badOk = !!badToast;
        }
        return { before, after, changed: before !== after, toast, status, badToast, badOk };
      })()`, { awaitPromise: true });
      entry.import = imp;
      add(`${slug} ${ex.kind === 'file-json' ? 'JSON' : '文本'} 文件导入：${spec.name} 读入后状态快照变化并给出反馈（纯前端 FileReader，不上传）`,
        !imp.error && imp.changed === true && /载入|导入|Imported|loaded/i.test(`${imp.toast} ${imp.status}`) && imp.badOk !== false,
        `changed=${imp.changed} status="${imp.status}" toast="${imp.toast}" badToast="${imp.badToast}"`);
    }

    // 5. 应用内导出：逐项真实下载 + 字节级验真
    entry.exports = {};
    await page.s('Page.bringToFront').catch(() => {});
    for (const ex of contract.exports.filter((e) => !e.kind.startsWith('file'))) {
      const got = await waitNewDownload(ctx, slug, ex.sel);
      if (got.error) {
        add(`${slug} 导出 ${ex.cap}（${ex.kind}）：${got.error}`, false, ex.sel);
        continue;
      }
      const val = validateBytes(ex.kind, got.buf, got.fileName);
      entry.exports[`${ex.kind}:${ex.cap}`] = { ...val, bytes: got.buf.length, file: got.fileName };
      add(`${slug} 导出 ${ex.cap}（${ex.kind}）：${val.detail}`, val.ok, `selector=${ex.sel} → ${val.detail}`);
      await sleep(120);
    }

    // 6. 主题切换 paper：实时重渲染，--bg 变纸感浅色
    const seqBefore = await page.evaluate("Number(document.body.dataset.previewSeq)");
    await page.evaluate("document.querySelector('#inspector [data-theme-id=\"paper\"]').click(); true");
    await page.waitFor(`Number(document.body.dataset.previewSeq) > ${seqBefore} && document.body.dataset.previewState === 'ready'`, 15000, `${slug} theme paper`);
    await sleep(200);
    const themed = await page.evalJson(`(() => { const f = document.querySelector('#preview-frame'); const cs = f.contentWindow.getComputedStyle(f.contentDocument.documentElement); return { bg: cs.getPropertyValue('--bg').trim(), active: document.querySelector('#inspector [data-theme-id].is-active')?.dataset.themeId, seq: Number(document.body.dataset.previewSeq) }; })()`);
    entry.theme = themed;
    add(`${slug} 切换主题 paper：预览重渲染，--bg 变为纸感浅色且皮肤选中 paper`, themed.bg === '#f5f0e6' && themed.active === 'paper' && themed.seq > seqBefore, JSON.stringify(themed));

    // 7. 工作台三种导出：single / pwa / static
    const doExport = async (form) => {
      await page.evaluate(`document.body.dataset.exportState = ''; document.querySelector('[data-export="${form}"]').click(); true`);
      await page.waitFor(`document.body.dataset.exportState === 'done' && document.body.dataset.exportForm === '${form}'`, 30000, `${slug} export ${form}`);
      return page.evalJson(`({ file: document.body.dataset.exportFile, bytes: Number(document.body.dataset.exportBytes) })`);
    };

    const exSingle = await doExport('single');
    const singlePath = await ctx.waitDownload(dlDir, exSingle.file);
    const singleBuf = await fsp.readFile(singlePath);
    const singleTxt = singleBuf.toString('utf8');
    entry.exportSingle = { file: exSingle.file, bytes: singleBuf.length, reported: exSingle.bytes };
    add(`${slug} 单文件 HTML 导出：下载落盘、字节与回执一致、与预览同源、含主容器/标题/署名、无外部脚本样式、≤300KB`,
      singleBuf.length === exSingle.bytes && singleTxt.toLowerCase().startsWith('<!doctype html>') && singleTxt.includes(markerHtml) && singleTxt.includes(contract.title) && singleTxt.includes('SpecForge') && singleTxt.includes('--bg:#f5f0e6') && !/<script[^>]+src=|<link[^>]+href=["']https?:/i.test(singleTxt) && singleBuf.length <= 300 * 1024,
      `${exSingle.file} ${(singleBuf.length / 1024).toFixed(1)}KB`);

    const exPwa = await doExport('pwa');
    const pwaPath = await ctx.waitDownload(dlDir, exPwa.file);
    const pwaBuf = await fsp.readFile(pwaPath);
    const pwaSnapDir = process.env.WEBAPPS_PWA_SNAPSHOT ? path.resolve(process.env.WEBAPPS_PWA_SNAPSHOT) : null;
    if (pwaSnapDir) { await fsp.mkdir(pwaSnapDir, { recursive: true }); await fsp.copyFile(pwaPath, path.join(pwaSnapDir, `${slug}-pwa.zip`)); }
    const zipPwa = unzip(pwaBuf);
    const pwaIdx = zipPwa.get('index.html')?.data.toString('utf8') ?? '';
    const pwaManifest = JSON.parse(zipPwa.get('manifest.webmanifest')?.data.toString('utf8') || '{}');
    const pwaSw = zipPwa.get('sw.js')?.data.toString('utf8') ?? '';
    const pwaReadme = zipPwa.get('README.txt')?.data.toString('utf8') ?? '';
    const pwaAttr = zipPwa.get('ATTRIBUTION.txt')?.data.toString('utf8') ?? '';
    const pwaIcon192 = zipPwa.get('icons/icon-192.png')?.data;
    const pwaIcon512 = zipPwa.get('icons/icon-512.png')?.data;
    entry.exportPwa = { file: exPwa.file, bytes: pwaBuf.length, reported: exPwa.bytes, entries: zipPwa.size };
    add(`${slug} PWA 套件 ZIP：index/manifest/sw/双图标/README/ATTRIBUTION 齐全；standalone + 相对 start_url；注册本地 sw；README/ATTRIBUTION 含 MIT + CC0-1.0`,
      pwaBuf.length === exPwa.bytes && ['index.html', 'manifest.webmanifest', 'sw.js', 'icons/icon-192.png', 'icons/icon-512.png', 'README.txt', 'ATTRIBUTION.txt'].every((n) => zipPwa.has(n)) &&
        pwaIdx.includes('serviceWorker.register("./sw.js")') && pwaIdx.includes('rel="manifest"') && pwaIdx.includes('./manifest.webmanifest') && pwaIdx.includes('name="theme-color"') && pwaIdx.includes('apple-mobile-web-app-capable') && pwaIdx.includes('--bg:#f5f0e6') && pwaManifest.display === 'standalone' && pwaManifest.start_url === './index.html' && pwaManifest.icons?.length === 2 &&
        pwaSw.includes('ASSETS') && pwaSw.includes("'./index.html'") && pwaSw.includes("'./icons/icon-512.png'") &&
        pwaIcon192 && pwaIcon192.length > 400 && pwaIcon192[0] === 0x89 && pwaIcon192.subarray(1, 4).toString('latin1') === 'PNG' &&
        pwaIcon512 && pwaIcon512.length > 1000 && pwaIcon512[0] === 0x89 &&
        pwaReadme.includes('MIT') && pwaReadme.includes('CC0-1.0') && pwaAttr.includes('MIT') && pwaAttr.includes('CC0-1.0'),
      `${exPwa.file} ${(pwaBuf.length / 1024).toFixed(1)}KB · ${zipPwa.size} 文件 · manifest="${pwaManifest.name}" theme=${pwaManifest.theme_color}`);

    // 8. PWA 真实离线 + 可安装性 + 减弱动效 + 真实触控
    {
      let pwaServer = null;
      let pwaPage = null;
      const pwaBuckets = { exceptions: [], consoleErrors: [], loadingFailed: [] };
      try {
        pwaServer = await ctx.serveZip(zipPwa);
        pwaPage = await openPage(conn, 'about:blank', { width: 390, height: 844, mobile: true, buckets: pwaBuckets });
        await pwaPage.s('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
        await pwaPage.goto(pwaServer.url, 1200);
        await pwaPage.waitFor(`document.readyState === 'complete' && !!document.querySelector(${JSON.stringify(contract.marker)})`, 15000, `${slug} PWA online`);
        const swReg = await pwaPage.evaluate(`(async () => { const reg = await navigator.serviceWorker.ready; return { scope: reg.scope, active: !!reg.active, caches: await caches.keys() }; })()`, { awaitPromise: true });
        await pwaPage.waitFor('!!navigator.serviceWorker.controller', 10000, `${slug} PWA SW controller`);
        const cacheInfo = await pwaPage.evaluate(`(async () => { const keys = await caches.keys(); const c = await caches.open(keys[0]); return { keys, entries: (await c.keys()).map((r) => new URL(r.url).pathname) }; })()`, { awaitPromise: true });

        let installInfo = { manifestUrl: '', manifestErrors: [], installabilityErrors: [], parsedDisplay: null, error: null };
        try {
          const man = await pwaPage.s('Page.getAppManifest');
          const inst = await pwaPage.s('Page.getInstallabilityErrors');
          installInfo = {
            manifestUrl: man.url || '',
            manifestErrors: (man.errors || []).map((e) => e.message || e.errorType || JSON.stringify(e)).slice(0, 5),
            installabilityErrors: (inst.installabilityErrors || []).map((e) => e.errorId).slice(0, 8),
            parsedDisplay: (() => { try { return JSON.parse(man.data || '{}').display || null; } catch { return null; } })(),
            error: null,
          };
        } catch (e) { installInfo.error = String(e).slice(0, 300); }
        entry.pwaInstall = installInfo;
        const okInstall = !installInfo.error && installInfo.installabilityErrors.length === 0 && installInfo.manifestErrors.length === 0 && installInfo.parsedDisplay === 'standalone' && /manifest\.webmanifest/.test(installInfo.manifestUrl);
        add(`${slug} PWA 可安装性：Chromium Manifest 0 错误 + getInstallabilityErrors 0 项`, okInstall,
          `errors=${JSON.stringify(installInfo.installabilityErrors)} manifestErrors=${JSON.stringify(installInfo.manifestErrors)} display=${installInfo.parsedDisplay || '-'} ${installInfo.error || ''}`);

        await pwaPage.s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
        const motion = await pwaPage.evaluate(`(() => { let maxA = 0, maxT = 0; for (const el of document.querySelectorAll('*')) { for (const p of [null, '::before', '::after']) { const cs = getComputedStyle(el, p); for (const v of cs.animationDuration.split(',')) maxA = Math.max(maxA, parseFloat(v) || 0); for (const v of cs.transitionDuration.split(',')) maxT = Math.max(maxT, parseFloat(v) || 0); } } return { reduce: matchMedia('(prefers-reduced-motion: reduce)').matches, maxAnimSec: maxA, maxTransitionSec: maxT }; })()`);
        await pwaPage.s('Emulation.setEmulatedMedia', { features: [] });
        entry.pwaMotion = motion;
        const okMotion = motion.reduce === true && motion.maxAnimSec <= 0.002 && motion.maxTransitionSec <= 0.002;
        add(`${slug} 减少动效仿真：prefers-reduced-motion 命中，全部元素 animation / transition ≤ 0.002s`, okMotion,
          `reduce=${motion.reduce} maxAnim=${motion.maxAnimSec}s maxTransition=${motion.maxTransitionSec}s`);

        await pwaPage.s('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
        await pwaPage.goto(pwaServer.url, 1000);
        await pwaPage.waitFor(`document.readyState === 'complete' && !!document.querySelector(${JSON.stringify(contract.marker)})`, 12000, `${slug} PWA offline reload`);
        const offlineState = await pwaPage.evaluate(`(() => { const nav = performance.getEntriesByType('navigation')[0]; return { online: navigator.onLine, controller: !!navigator.serviceWorker.controller, marker: !!document.querySelector(${JSON.stringify(contract.marker)}), title: document.title, textLen: document.body.innerText.trim().length, bg: getComputedStyle(document.body).backgroundColor, transferSize: nav ? nav.transferSize : -1, dclMs: nav ? Math.round(nav.domContentLoadedEventEnd) : -1, domNodes: document.getElementsByTagName('*').length }; })()`);
        const okOffline = offlineState.online === false && offlineState.controller && offlineState.marker && offlineState.title.length > 0 && offlineState.textLen > 8 && offlineState.bg === 'rgb(245, 240, 230)' && offlineState.transferSize === 0 && offlineState.dclMs >= 0 && offlineState.dclMs < 3000 && pwaBuckets.exceptions.length === 0 && pwaBuckets.consoleErrors.length === 0;
        entry.pwaOffline = { ...offlineState, swScope: swReg.scope, swActive: swReg.active, cacheKeys: cacheInfo.keys, cached: cacheInfo.entries, buckets: pwaBuckets };
        add(`${slug} PWA 真实离线：Service Worker 接管并缓存（${cacheInfo.entries.length} 项）→ 断网重新加载仍完整渲染、纸感底色、0 异常`, okOffline,
          `online=${offlineState.online} controller=${offlineState.controller} title="${offlineState.title}" transfer=${offlineState.transferSize} dcl=${offlineState.dclMs}ms ex=${pwaBuckets.exceptions.length} ce=${pwaBuckets.consoleErrors.length}`);

        // 真实触控：CDP touchStart/touchEnd 点击主控件，快照必须变化
        const beforeSnap = await pwaPage.evaluate('JSON.stringify(window.__sfApp.snapshot())');
        const pos = await ctx.touchTap(pwaPage, contract.primary);
        await sleep(380);
        const afterSnap = await pwaPage.evaluate('JSON.stringify(window.__sfApp.snapshot())');
        const changed = beforeSnap !== afterSnap;
        const okSize = pos.w >= 44 && pos.h >= 44;
        entry.pwaTouch = { selector: contract.primary, before: String(beforeSnap).slice(0, 160), after: String(afterSnap).slice(0, 160), changed, target: { w: Math.round(pos.w), h: Math.round(pos.h) }, okSize, x: Math.round(pos.x), y: Math.round(pos.y) };
        add(`${slug} 真实触控：CDP touchStart/touchEnd 命中主控件（${Math.round(pos.w)}×${Math.round(pos.h)}，≥44px），状态快照变化`, changed && okSize,
          `selector=${contract.primary} target=${Math.round(pos.w)}×${Math.round(pos.h)} changed=${changed}`);
      } catch (e) {
        entry.pwaOffline = { error: String(e).slice(0, 500) };
        add(`${slug} PWA 设备仿真/离线/触控复验`, false, String(e).slice(0, 360));
      } finally {
        try { if (pwaPage) await pwaPage.close(); } catch { /* ignore */ }
        try { if (pwaServer) await pwaServer.close(); } catch { /* ignore */ }
      }
    }

    const exStatic = await doExport('static');
    const staticPath = await ctx.waitDownload(dlDir, exStatic.file);
    const staticBuf = await fsp.readFile(staticPath);
    const zipStatic = unzip(staticBuf);
    const stIdx = zipStatic.get('index.html')?.data.toString('utf8') ?? '';
    const stReadme = zipStatic.get('README.txt')?.data.toString('utf8') ?? '';
    entry.exportStatic = { file: exStatic.file, bytes: staticBuf.length, reported: exStatic.bytes, entries: zipStatic.size };
    add(`${slug} 静态站点包 ZIP：index/manifest/双图标/README/ATTRIBUTION、无 sw.js；index 不注册 Service Worker`,
      staticBuf.length === exStatic.bytes && ['index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'README.txt', 'ATTRIBUTION.txt'].every((n) => zipStatic.has(n)) && !zipStatic.has('sw.js') && !stIdx.includes('serviceWorker.register') && stIdx.includes(markerHtml) && stReadme.includes('静态网站') && stReadme.includes('MIT'),
      `${exStatic.file} ${(staticBuf.length / 1024).toFixed(1)}KB · ${zipStatic.size} 文件`);

    // 9. 英文模式：chrome 0 中文残留
    // 切换到英文前清掉本应用的中文阶段本地数据，确保英文默认态是干净的编辑稿（真实用户数据不在此列）
    await page.evaluate(`Object.keys(localStorage).filter((k) => k.startsWith('sfweb:${slug}:')).forEach((k) => localStorage.removeItem(k)); true`);
    const enUrl = `${baseUrl}?lang=en&tab=apps&app=${encodeURIComponent(id)}`;
    await page.goto(enUrl);
    await page.waitFor(`document.documentElement.lang === 'en' && ${readyExpr}`, 25000, `${slug} en ready`);
    await sleep(280);
    // 中文/英文 chrome 均用浏览器内真实正则扫描文本节点
    const en = await page.evalJson(`(() => {
      const f = document.querySelector('#preview-frame'); const d = f.contentDocument;
      const re = /[\\u3400-\\u9fff]/;
      const cjkTags = (root) => { const out = []; for (const el of root.querySelectorAll('*')) { const tag = el.tagName; if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') continue; for (const n of el.childNodes) { if (n.nodeType === 3 && re.test(n.nodeValue || '')) out.push(el.tagName + '.' + (el.className || '').toString().slice(0, 20) + ': ' + n.nodeValue.trim().slice(0, 30)); } } return out.slice(0, 8); };
      return {
        iframeLang: d.documentElement.lang, iframeTitle: d.title,
        cjkIframe: cjkTags(d.body),
        cjkStage: cjkTags(document.querySelector('#stage-head')),
        cjkInspector: cjkTags(document.querySelector('#inspector')),
        cjkLibrary: cjkTags(document.querySelector('#template-list')),
        stageTitle: document.querySelector('#stage-head h1')?.textContent?.trim(),
        count: document.querySelector('#library-count')?.textContent?.trim(),
        wireTitle: d.querySelector('h1')?.textContent?.trim(),
        wireCredit: d.querySelector('.sf-credit')?.textContent?.trim(),
      };
    })()`);
    entry.english = en;
    const cjkIframeOk = contract.cjkContent ? true : en.cjkIframe.length === 0;
    const cjkInspectorOk = contract.cjkContent ? true : en.cjkInspector.length === 0;
    add(`${slug} 英文模式（?lang=en）：应用 html lang=en、署名英文，应用 chrome / 舞台 / 配置面板 / 模板列表 0 中文残留${contract.cjkContent ? '（汉字/量词/诗句内容本身按契约放行，含内容选择项）' : ''}`,
      en.iframeLang === 'en' && cjkIframeOk && en.cjkStage.length === 0 && cjkInspectorOk && en.cjkLibrary.length === 0 && /apps/.test(en.count || '') && en.wireCredit.includes('Built with SpecForge'),
      `iframe="${en.iframeTitle}" h1="${en.wireTitle}" stage="${en.stageTitle}" cjkIframe=${en.cjkIframe.length}${en.cjkIframe.length ? ' ' + JSON.stringify(en.cjkIframe.slice(0, 3)) : ''} cjkStage=${JSON.stringify(en.cjkStage)} cjkInsp=${JSON.stringify(en.cjkInspector)} cjkLib=${JSON.stringify(en.cjkLibrary)}`);

    // 10. 导出单文件离线 file:// 三视口（390 / 768 / 1440），截图 + 无溢出 + 主控件 ≥44
    const fileUrl = pathToFileURL(singlePath).href;
    const vp = {};
    entry.viewports = vp;
    appBuckets.exceptions.length = 0;
    appBuckets.consoleErrors.length = 0;
    for (const [w, h, mobile] of [[390, 844, true], [768, 1024, true], [1440, 900, false]]) {
      await appPage.s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile, screenWidth: w, screenHeight: h, screenOrientation: { type: mobile ? 'portraitPrimary' : 'landscapePrimary', angle: mobile ? 0 : 90 } });
      await appPage.goto(fileUrl);
      try { await appPage.waitFor("document.readyState === 'complete' && document.body && document.body.innerText.trim().length > 40", 8000, `file ${w}`); } catch { /* 记录 */ }
      await sleep(420);
      const shot = path.join(shotsDir, `${slug}-${w}.png`);
      await appPage.screenshot(shot);
      vp[String(w)] = await appPage.evalJson(`(() => { const p = document.querySelector(${JSON.stringify(contract.primary)}); const r = p ? p.getBoundingClientRect() : null; return { iw: innerWidth, ih: innerHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, title: document.title, textLen: document.body.innerText.trim().length, h1: document.querySelector('h1')?.textContent?.trim() || '', crash: document.body.innerText.includes('Error') ? document.body.innerText.slice(0, 120) : '', marker: !!document.querySelector(${JSON.stringify(contract.marker)}), primary: r ? { w: Math.round(r.width), h: Math.round(r.height) } : null }; })()`);
    }
    const vpOk = ['390', '768', '1440'].every((k) => {
      const v = vp[k];
      return v && v.sw <= v.iw + 1 && v.textLen > 40 && v.title.length > 0 && v.h1.length > 0 && !v.crash && v.marker && v.primary && v.primary.h >= 44 && v.primary.w >= 44;
    }) && appBuckets.exceptions.length === 0 && appBuckets.consoleErrors.length === 0;
    add(`${slug} 导出单文件离线 file:// 三视口（390×844 / 768×1024 / 1440×900）：无横向溢出、标题/正文/主容器/主控件 ≥44px、无崩溃文案、0 异常`,
      vpOk, JSON.stringify(vp).slice(0, 520) + ` ex=${appBuckets.exceptions.length} ce=${appBuckets.consoleErrors.length}`);

    // 11. 0 异常
    entry.errors = { exceptions: [...buckets.exceptions], consoleErrors: [...buckets.consoleErrors] };
    add(`${slug} 全程 0 未捕获异常 / 0 控制台错误`, buckets.exceptions.length === 0 && buckets.consoleErrors.length === 0, `ex=${buckets.exceptions.length} ce=${buckets.consoleErrors.length}${buckets.exceptions.concat(buckets.consoleErrors).slice(0, 2).join(' | ')}`);
  } catch (err) {
    add(`${slug} Curio 探针未抛异常`, false, err instanceof Error ? (err.stack ?? err.message).slice(0, 600) : String(err));
  }
}
