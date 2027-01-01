// SpecForge Web 应用探针（Phase D / M2）：12 个应用逐一验证
// - 工作台内 srcdoc 实时预览（zh）：标题/语言/无横向溢出/无障碍基本项/零远程引用/署名
// - 每个应用的真实交互（计时、换算、翻卡、活动弹窗+ICS+海报、白噪音播放、封面 SVG+PNG、倒计时、测验、邀请函、作品集、分账、配色）
// - 预览与导出同源：single HTML / PWA ZIP / 静态站点 ZIP 三种交付物真实下载并解包核对
// - PWA 真实离线（无头 Edge，非真机）：托管 PWA ZIP → Service Worker 接管并缓存 → CDP 断网重新加载仍完整渲染
// - 英文模式（?lang=en）：应用内 0 中文残留
// - 导出单文件离线（file://）三视口 390×844 / 768×1024 / 1440×900：无横向溢出、可渲染
// - Web AppSpec 制作档案（zh/en 双语、6 节点、4 门禁、2 条未验证声明、无“归档保留原文”提示）
// 用法：npm run workbench:build && node scripts/probe-webapps.mjs
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { preview } from 'vite';
import { withEdge, openPage, sleep, unzip } from '../engines/3d/scripts/studio-harness.mjs';
import { loadCurioContracts, runCurioApp } from './lib/webapps-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..');
const DIST = path.join(REPO_ROOT, 'apps', 'workbench', 'dist');
const PROBES = path.join(REPO_ROOT, 'docs', 'probes');
const REPORT = process.env.WEBAPPS_REPORT ? path.resolve(process.env.WEBAPPS_REPORT) : path.join(PROBES, '2027-01-01-webapps.json');
const SHOTS_DIR = path.join(PROBES, 'webapps-2027-01-01');

const APPS = [
  { slug: 'pomodoro', title: '番茄钟', enTitle: 'Pomodoro Timer', marker: 'id="toggle"' },
  { slug: 'unit-converter', title: '单位换算', enTitle: 'Unit Converter', marker: 'id="resultValue"' },
  { slug: 'flashcards', title: '闪卡记忆', enTitle: 'Flashcards', marker: 'id="frontText"' },
  { slug: 'event-landing', title: '活动落地页', enTitle: 'Event Landing', marker: 'id="countdown"' },
  { slug: 'white-noise', title: '白噪音机', enTitle: 'White Noise', marker: 'id="playBtn"' },
  { slug: 'cover-studio', title: '封面排版器', enTitle: 'Cover Studio', marker: 'id="coverSvg"' },
  { slug: 'countdown', title: '倒计时与纪念日', enTitle: 'Countdown & Milestones', marker: 'id="cdDays"' },
  { slug: 'quiz', title: '随堂测验', enTitle: 'Quiz Builder', marker: 'id="startBtn"' },
  { slug: 'invitation', title: '电子邀请函', enTitle: 'Invitation', marker: 'id="posterBtn"' },
  { slug: 'portfolio', title: '作品集', enTitle: 'Portfolio', marker: 'id="projectGrid"' },
  { slug: 'split-bill', title: '分账器', enTitle: 'Split Bill', marker: 'id="billTotal"' },
  { slug: 'color-palette', title: '配色生成器', enTitle: 'Color Palette', marker: 'id="palette"' },
];

// 触控验收：用 CDP 真实 touchStart/touchEnd 点击主控件，并读取点击前后的状态指纹（必须发生变化）。
const TOUCH = {
  pomodoro: { sel: '#toggle', read: "document.querySelector('#toggle').textContent.trim()" },
  'unit-converter': { sel: '.cat[data-cat="temperature"]', read: "document.getElementById('resultUnit').textContent.trim()" },
  flashcards: { sel: '#card', read: "document.getElementById('card').getAttribute('aria-pressed')" },
  'event-landing': { sel: '#ctaBtn', read: "document.getElementById('rsvpDialog').open" },
  'white-noise': { sel: '#playBtn', read: "document.getElementById('statusPill').textContent.trim()" },
  'cover-studio': { sel: '#svgBtn', read: "document.getElementById('toast').textContent.trim()" },
  countdown: { sel: '#shareBtn', read: "document.getElementById('toast').textContent.trim()" },
  quiz: { sel: '#startBtn', read: "document.getElementById('startView').hidden" },
  invitation: {
    sel: '#rsvpBtn',
    setup: "(() => { const set=(id,v)=>{ const el=document.getElementById(id); const proto=el.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto,'value').set.call(el,v); el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true})); }; set('rsvpName','Ada'); set('rsvpGuests','2'); return true; })()",
    read: "document.getElementById('rsvpResult').hidden",
  },
  portfolio: { sel: '.filters .chip[data-filter="system"]', read: "document.querySelectorAll('#projectGrid .proj').length" },
  'split-bill': { sel: '#plusPerson', read: "document.getElementById('peopleCount').textContent.trim()" },
  'color-palette': { sel: '#shuffleBtn', read: "document.getElementById('baseInput').value" },
};

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('[probe-webapps] 缺少 apps/workbench/dist —— 先运行 npm run workbench:build');
  process.exit(2);
}
await fsp.mkdir(SHOTS_DIR, { recursive: true });

const checks = [];
let failed = 0;
const add = (name, ok, detail = '') => {
  checks.push({ name, ok: !!ok, detail: String(detail ?? '').slice(0, 900) });
  if (!ok) failed += 1;
  console.log(`${ok ? '  ✓' : '  ✗'} ${name}${detail ? ` — ${String(detail).slice(0, 240)}` : ''}`);
};

async function waitDownload(dir, filename, timeoutMs = 30000) {
  const file = path.join(dir, filename);
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const st = await fsp.stat(file).catch(() => null);
    if (st && st.isFile() && st.size > 0) {
      await sleep(250);
      const st2 = await fsp.stat(file).catch(() => null);
      if (st2 && st2.size === st.size) return file;
    }
    await sleep(120);
  }
  throw new Error(`下载超时：${filename}（目录：${(await fsp.readdir(dir).catch(() => [])).join(', ') || '空'}）`);
}

// 把解包后的 PWA 套件按真实静态站点方式托管在 127.0.0.1 随机端口，用于无头浏览器离线复验。
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
};
function serveZip(zipMap) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let name = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname).replace(/^\/+/, '');
      if (!name) name = 'index.html';
      if (name === 'favicon.ico') {
        res.writeHead(204);
        res.end();
        return;
      }
      const item = zipMap.get(name);
      if (!item) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(name).toLowerCase()] || 'application/octet-stream',
        'Content-Length': item.data.length,
        'Cache-Control': 'no-store',
        'Connection': 'close',
      });
      res.end(item.data);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        url: `http://127.0.0.1:${port}/index.html`,
        close: () => new Promise((r) => { server.close(() => r()); server.closeAllConnections?.(); }),
      });
    });
  });
}

async function touchTap(page, selector) {
  const locate = `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return { error: 'missing selector' }; el.scrollIntoView({ block: 'center', inline: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, vw: innerWidth, vh: innerHeight }; })()`;
  let pos = await page.evaluate(locate);
  if (pos?.error) throw new Error(pos.error);
  await sleep(120);
  pos = await page.evaluate(locate);
  if (!(pos.x > 0 && pos.x < pos.vw && pos.y > 0 && pos.y < pos.vh)) throw new Error(`touch target off-screen: ${JSON.stringify(pos)}`);
  await page.s('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pos.x, y: pos.y, id: 1, radiusX: 6, radiusY: 6, force: 1 }] });
  await sleep(45);
  await page.s('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(350);
  return pos;
}

let server = null;
let baseUrl = process.env.SITE_URL ? process.env.SITE_URL.replace(/\/?$/, '/') : '';
if (!baseUrl) {
  server = await preview({
    configFile: path.join(REPO_ROOT, 'apps', 'workbench', 'vite.config.ts'),
    preview: { host: '127.0.0.1', port: 5193, strictPort: false, open: false },
  });
  baseUrl = server.resolvedUrls?.local?.[0] ?? 'http://127.0.0.1:5193/';
}
const report = { startedAt: new Date().toISOString(), baseUrl, apps: {}, checks: [] };

const INTERACTIONS = {
  pomodoro: `
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const time0 = d.getElementById('time').textContent.trim();
    d.getElementById('toggle').click();
    await sleep(1350);
    const time1 = d.getElementById('time').textContent.trim();
    const labelRunning = d.getElementById('toggle').textContent.trim();
    const ariaRunning = d.getElementById('toggle').getAttribute('aria-label');
    d.getElementById('toggle').click();
    await sleep(160);
    const labelPaused = d.getElementById('toggle').textContent.trim();
    d.getElementById('skip').click();
    await sleep(150);
    const phase = d.body.dataset.phase;
    const timeSkip = d.getElementById('time').textContent.trim();
    const pill = d.getElementById('phasePill').textContent.trim();
    d.getElementById('reset').click();
    await sleep(80);
    const timeReset = d.getElementById('time').textContent.trim();
    return { time0, time1, labelRunning, ariaRunning, labelPaused, phase, timeSkip, pill, timeReset };
  `,
  'unit-converter': `
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const setVal = (el, v) => { const s = Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set; s.call(el, v); el.dispatchEvent(new w.Event('input', { bubbles: true })); };
    const amount = d.getElementById('amount');
    const initUnit = d.getElementById('resultUnit').textContent.trim();
    d.querySelector('.cat[data-cat="temperature"]').click();
    await sleep(60);
    setVal(amount, '100');
    await sleep(60);
    const res1 = d.getElementById('resultValue').textContent.trim();
    const unit1 = d.getElementById('resultUnit').textContent.trim();
    const formula1 = d.getElementById('formula').textContent.replace(/\\s+/g, ' ').trim();
    const from0 = d.getElementById('fromSelect').value, to0 = d.getElementById('toSelect').value;
    d.getElementById('swap').click();
    await sleep(60);
    const from1 = d.getElementById('fromSelect').value, to1 = d.getElementById('toSelect').value;
    const res2 = d.getElementById('resultValue').textContent.trim();
    const unit2 = d.getElementById('resultUnit').textContent.trim();
    setVal(amount, 'abc');
    await sleep(50);
    const errHidden = d.getElementById('err').hidden;
    const resBad = d.getElementById('resultValue').textContent.trim();
    setVal(amount, '100');
    await sleep(40);
    d.getElementById('copy').click();
    await sleep(180);
    const toastCopy = d.getElementById('toast').textContent.trim();
    d.getElementById('share').click();
    await sleep(180);
    const toastShare = d.getElementById('toast').textContent.trim();
    return { initUnit, res1, unit1, formula1, from0, to0, from1, to1, res2, unit2, errHidden, resBad, toastCopy, toastShare, hash: w.location.hash };
  `,
  flashcards: `
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const front0 = d.getElementById('frontText').textContent.trim();
    const pressed0 = d.getElementById('card').getAttribute('aria-pressed');
    d.getElementById('card').click();
    await sleep(80);
    const pressed1 = d.getElementById('card').getAttribute('aria-pressed');
    const backText = d.getElementById('backText').textContent.trim();
    d.getElementById('known').click();
    await sleep(120);
    const mastery1 = d.getElementById('masteryText').textContent.trim();
    const front1 = d.getElementById('frontText').textContent.trim();
    const note1 = d.getElementById('note').textContent.replace(/\\s+/g, ' ').trim();
    d.getElementById('prev').click();
    await sleep(80);
    const frontBack = d.getElementById('frontText').textContent.trim();
    d.getElementById('shuffleBtn').click();
    await sleep(100);
    const noteShuffle = d.getElementById('note').textContent.trim();
    d.getElementById('resetBtn').click();
    await sleep(100);
    const masteryReset = d.getElementById('masteryText').textContent.trim();
    const dailyReset = d.getElementById('dailyText').textContent.trim();
    return { front0, pressed0, pressed1, backText, mastery1, front1, note1, frontBack, noteShuffle, masteryReset, dailyReset };
  `,
  'event-landing': `
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const cdD = d.getElementById('cdD').textContent.trim();
    const cdGridHidden = d.getElementById('cdGrid').hidden;
    const ctaText = d.getElementById('ctaBtn').textContent.replace(/\\s+/g, ' ').trim();
    d.getElementById('ctaBtn').click();
    await sleep(120);
    const dlg = d.getElementById('rsvpDialog');
    const openAfterCta = dlg.open === true || dlg.hasAttribute('open');
    const dialogTitle = d.getElementById('rsvpTitle').textContent.trim();
    d.getElementById('closeDialogBtn').click();
    await sleep(120);
    const openAfterClose = dlg.open === true || dlg.hasAttribute('open');
    const agendaItems = d.querySelectorAll('.agenda li').length;
    return { cdD, cdGridHidden, ctaText, openAfterCta, dialogTitle, openAfterClose, agendaItems };
  `,
  'white-noise': `
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const sound0 = d.getElementById('heroSound').textContent.trim();
    d.getElementById('playBtn').click();
    await sleep(650);
    const playing = d.body.classList.contains('is-playing');
    const labelWhilePlaying = d.getElementById('playLabel')?.textContent?.trim() || d.getElementById('playBtn').textContent.trim();
    const statusPlaying = d.getElementById('statusPill').textContent.trim();
    const timerText = d.getElementById('timerText').textContent.trim();
    const snds = Array.from(d.querySelectorAll('.snd'));
    const other = snds.find((b) => b.getAttribute('aria-pressed') !== 'true') || snds[0];
    const otherSound = other.dataset.sound;
    if (otherSound) other.click();
    await sleep(150);
    const sound1 = d.getElementById('heroSound').textContent.trim();
    const pressedNew = d.querySelector('.snd[data-sound="' + otherSound + '"]').getAttribute('aria-pressed');
    const layerSel = d.getElementById('layerSelect');
    const layerOpts = Array.from(layerSel.options).map((o) => o.value).filter((v) => v !== 'none');
    if (layerOpts[0]) { layerSel.value = layerOpts[0]; layerSel.dispatchEvent(new w.Event('change', { bubbles: true })); }
    await sleep(160);
    const heroMix = d.getElementById('heroMix').textContent.trim();
    const segs = Array.from(d.querySelectorAll('.seg'));
    const otherSeg = segs.find((b) => b.getAttribute('aria-pressed') !== 'true') || segs[0];
    const otherVol = otherSeg.dataset.vol;
    otherSeg.click();
    await sleep(100);
    const pressedVol = d.querySelector('.seg[data-vol="' + otherVol + '"]').getAttribute('aria-pressed');
    d.getElementById('playBtn').click();
    await sleep(450);
    const stopped = !d.body.classList.contains('is-playing');
    return { sound0, playing, labelWhilePlaying, statusPlaying, timerText, otherSound, sound1, pressedNew, layerChosen: layerOpts[0] || null, heroMix, otherVol, pressedVol, stopped };
  `,
  'cover-studio': `
    const ratio = d.body.dataset.ratio;
    const svg = d.getElementById('coverSvg');
    const svgText = svg ? svg.textContent.replace(/\\s+/g, ' ').trim() : '';
    const viewBox = svg ? svg.getAttribute('viewBox') : null;
    const kicker = ${JSON.stringify('SPECFORGE PRESENTS')};
    return { ratio, viewBox, svgText, hasKicker: svgText.includes(kicker), w: svg ? svg.getAttribute('width') : null, h: svg ? svg.getAttribute('height') : null };
  `,
  countdown: `
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const label0 = d.getElementById('eventLabel').textContent.trim();
    const days0 = d.getElementById('cdDays').textContent.trim();
    const hours0 = d.getElementById('cdHours').textContent.trim();
    const targetText = d.getElementById('targetText').textContent.trim();
    const list0 = d.querySelectorAll('#eventList .item').length;
    const empty0 = d.getElementById('emptyHint').hidden;
    d.getElementById('evName').value = 'Summer Trip';
    d.getElementById('evDate').value = '2027-07-01T08:00';
    d.getElementById('addEvent').click();
    await sleep(120);
    const label1 = d.getElementById('eventLabel').textContent.trim();
    const list1 = d.querySelectorAll('#eventList .item').length;
    const activeId = d.querySelector('#eventList .item.active')?.getAttribute('data-id') || '';
    const msg = d.getElementById('formMsg').textContent.trim();
    const empty1 = d.getElementById('emptyHint').hidden;
    const storedKeys = Object.keys(w.localStorage).filter((k) => k.startsWith('sfweb:countdown:'));
    d.querySelector('#eventList [data-pick="primary"]').click();
    await sleep(80);
    const label2 = d.getElementById('eventLabel').textContent.trim();
    d.getElementById('shareBtn').click();
    await sleep(220);
    const shareToast = d.getElementById('toast').textContent.trim();
    d.getElementById('resetBtn').click();
    await sleep(60);
    return { label0, days0, hours0, targetText, list0, empty0, label1, list1, activeId, msg, empty1, storedKeys, label2, shareToast };
  `,
  quiz: `
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    d.getElementById('startBtn').click();
    await sleep(100);
    const startHidden = d.getElementById('startView').hidden;
    const qCounter0 = d.getElementById('qCounter').textContent.trim();
    const qText0 = d.getElementById('qText').textContent.trim();
    let steps = 0;
    for (let i = 0; i < 5; i++) {
      const right = d.querySelector('#opts .opt[data-correct="true"]');
      if (!right) break;
      right.click();
      await sleep(50);
      if (!d.getElementById('opts').querySelector('.opt.correct')) break;
      steps += 1;
      d.getElementById('nextBtn').click();
      await sleep(60);
    }
    const resultHidden = d.getElementById('resultView').hidden;
    const score = d.getElementById('scoreBig').textContent.trim();
    const verdict = d.getElementById('verdict').textContent.trim();
    const detail = d.getElementById('scoreDetail').textContent.trim();
    const review = d.querySelectorAll('#reviewList li').length;
    const best = d.getElementById('bestText').textContent.trim();
    const storedKeys = Object.keys(w.localStorage).filter((k) => k.startsWith('sfweb:quiz:'));
    return { startHidden, qCounter0, qText0, steps, resultHidden, score, verdict, detail, review, best, storedKeys };
  `,
  invitation: `
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const names0 = d.getElementById('inviteNames').textContent.trim();
    const date0 = d.getElementById('inviteDate').textContent.trim();
    const venue0 = d.getElementById('inviteVenue').textContent.trim();
    const days0 = d.getElementById('daysLeft').textContent.trim();
    const rsvpHidden0 = d.getElementById('rsvpResult').hidden;
    d.getElementById('rsvpName').value = 'Ada';
    d.getElementById('rsvpGuests').value = '2';
    d.getElementById('rsvpBtn').click();
    await sleep(100);
    const rsvpHidden1 = d.getElementById('rsvpResult').hidden;
    const rsvpText = d.getElementById('rsvpResult').textContent.replace(/\\s+/g, ' ').trim();
    const storedKeys = Object.keys(w.localStorage).filter((k) => k.startsWith('sfweb:invitation:'));
    const storedRaw = w.localStorage.getItem(storedKeys[0] || '') || '';
    d.getElementById('shareBtn').click();
    await sleep(220);
    const shareToast = d.getElementById('toast').textContent.trim();
    return { names0, date0, venue0, days0, rsvpHidden0, rsvpHidden1, rsvpText, storedKeys, storedAda: storedRaw.includes('Ada'), shareToast };
  `,
  portfolio: `
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const cards0 = d.querySelectorAll('#projectGrid .proj').length;
    const count0 = d.getElementById('resultCount').textContent.trim();
    const saved0 = d.getElementById('savedCount').textContent.trim();
    d.querySelector('.filters [data-filter="system"]').click();
    await sleep(80);
    const filtered = d.querySelectorAll('#projectGrid .proj').length;
    const activeChip = d.querySelector('.filters .chip[aria-pressed="true"]')?.getAttribute('data-filter') || '';
    d.querySelector('[data-open="atlas"]').click();
    await sleep(100);
    const modalOpen = !d.getElementById('projectModal').hidden;
    const modalTitle = d.getElementById('modalTitle').textContent.trim();
    const outcomes = d.querySelectorAll('#modalOutcomes li').length;
    d.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await sleep(80);
    const modalClosed = d.getElementById('projectModal').hidden;
    d.querySelector('.filters [data-filter="all"]').click();
    await sleep(80);
    const cardsAll = d.querySelectorAll('#projectGrid .proj').length;
    d.querySelector('[data-save="northwind"]').click();
    await sleep(80);
    const saved1 = d.getElementById('savedCount').textContent.trim();
    const savedPressed = d.querySelector('[data-save="northwind"]').getAttribute('aria-pressed');
    const storedKeys = Object.keys(w.localStorage).filter((k) => k.startsWith('sfweb:portfolio:'));
    const storedRaw = w.localStorage.getItem(storedKeys[0] || '') || '';
    d.getElementById('shareBtn').click();
    await sleep(220);
    const shareToast = d.getElementById('toast').textContent.trim();
    d.getElementById('copyEmail').click();
    await sleep(220);
    const emailToast = d.getElementById('toast').textContent.trim();
    return { cards0, count0, saved0, filtered, activeChip, modalOpen, modalTitle, outcomes, modalClosed, cardsAll, saved1, savedPressed, storedKeys, storedSaved: storedRaw.includes('northwind'), shareToast, emailToast };
  `,
  'split-bill': `
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const setVal = (el, v) => { const s = Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set; s.call(el, v); el.dispatchEvent(new w.Event('input', { bubbles: true })); };
    const per0 = d.getElementById('perPerson').getAttribute('data-value');
    const list0 = d.querySelectorAll('#shareList li').length;
    const name0 = d.querySelector('#namesList .personName')?.value || '';
    setVal(d.getElementById('billTotal'), '300');
    await sleep(60);
    const per300 = d.getElementById('perPerson').getAttribute('data-value');
    d.getElementById('plusPerson').click();
    await sleep(60);
    const people5 = d.getElementById('peopleCount').textContent.trim();
    const per5 = d.getElementById('perPerson').getAttribute('data-value');
    d.getElementById('minusPerson').click();
    d.getElementById('minusPerson').click();
    await sleep(80);
    const people3 = d.getElementById('peopleCount').textContent.trim();
    const per3 = d.getElementById('perPerson').getAttribute('data-value');
    const grand3 = d.getElementById('grandTotal').textContent.trim();
    const firstInput = d.querySelector('#namesList .personName');
    firstInput.value = 'Ava';
    firstInput.dispatchEvent(new w.Event('input', { bubbles: true }));
    firstInput.dispatchEvent(new w.Event('change', { bubbles: true }));
    await sleep(60);
    const firstName = d.querySelector('#shareList .nm').textContent.trim();
    setVal(d.getElementById('billTotal'), '301');
    const round = d.getElementById('roundToggle');
    round.checked = true; round.dispatchEvent(new w.Event('change', { bubbles: true }));
    await sleep(70);
    const perRound = d.getElementById('perPerson').getAttribute('data-value');
    const roundNote = d.getElementById('roundNote').textContent.trim();
    round.checked = false; round.dispatchEvent(new w.Event('change', { bubbles: true }));
    setVal(d.getElementById('billTotal'), '300');
    await sleep(70);
    const storedKeys = Object.keys(w.localStorage).filter((k) => k.startsWith('sfweb:split-bill:'));
    d.getElementById('copyBtn').click();
    await sleep(220);
    const copyToast = d.getElementById('toast').textContent.trim();
    return { per0, list0, name0, per300, people5, per5, people3, per3, grand3, firstName, perRound, roundNote, perFinal: d.getElementById('perPerson').getAttribute('data-value'), storedKeys, copyToast };
  `,
  'color-palette': `
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const count0 = d.querySelectorAll('#palette .swatch').length;
    const hex0 = Array.from(d.querySelectorAll('#palette .swatch')).map((b) => b.getAttribute('data-hex'));
    const base0 = d.getElementById('baseInput').value;
    const chips0 = d.getElementById('harmonyChip').textContent.trim() + ' | ' + d.getElementById('countChip').textContent.trim() + ' | ' + d.getElementById('formatChip').textContent.trim();
    const contrast0 = d.querySelectorAll('#palette .cr').length;
    d.querySelector('#palette .swatch').click();
    await sleep(220);
    const copyToast = d.getElementById('toast').textContent.trim();
    d.getElementById('shuffleBtn').click();
    await sleep(100);
    const base1 = d.getElementById('baseInput').value;
    const hex1 = Array.from(d.querySelectorAll('#palette .swatch')).map((b) => b.getAttribute('data-hex'));
    const changed = hex1.some((h, i) => h !== hex0[i]);
    const input = d.getElementById('baseInput');
    input.value = '#ff0000';
    d.getElementById('applyBtn').click();
    await sleep(80);
    const base2 = d.getElementById('baseInput').value;
    const hex2 = Array.from(d.querySelectorAll('#palette .swatch')).map((b) => b.getAttribute('data-hex'));
    const count2 = hex2.length;
    const contrast1 = d.querySelectorAll('#palette .cr').length;
    input.value = 'oops';
    d.getElementById('applyBtn').click();
    await sleep(80);
    const invalidToast = d.getElementById('toast').textContent.trim();
    const count3 = d.querySelectorAll('#palette .swatch').length;
    const baseAfterInvalid = d.getElementById('baseInput').value;
    d.getElementById('shareBtn').click();
    await sleep(220);
    const shareToast = d.getElementById('toast').textContent.trim();
    return { count0, hex0, base0, chips0, contrast0, copyToast, base1, hex1, changed, base2, hex2, count2, contrast1, invalidToast, count3, baseAfterInvalid, shareToast };
  `,
};

try {
  await withEdge('forge-webapps-', async ({ conn, browser }) => {
    report.browser = browser;
    const dlDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'forge-webapps-dl-'));
    await conn.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dlDir, eventsEnabled: true });
    const buckets = { exceptions: [], consoleErrors: [], loadingFailed: [] };
    const page = await openPage(conn, 'about:blank', { width: 1440, height: 900, deviceScaleFactor: 1, buckets });

    await page.goto(baseUrl);
    await page.waitFor("document.body.dataset.ready === '1'", 20000, 'workbench ready');
    await page.evaluate("Object.keys(localStorage).filter((k) => k.startsWith('sfweb:')).forEach((k) => localStorage.removeItem(k)); localStorage.removeItem('specforge:workbench:v1'); true");

    // 离线导出单文件复查页（独立 target，不会干扰工作台）
    const appBuckets = { exceptions: [], consoleErrors: [], loadingFailed: [] };
    const appPage = await openPage(conn, 'about:blank', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true, buckets: appBuckets, enableNetwork: false });

    for (const app of APPS) {
      const entry = { slug: app.slug };
      report.apps[app.slug] = entry;
      buckets.exceptions.length = 0;
      buckets.consoleErrors.length = 0;
      const id = `web:${app.slug}`;
      console.log(`\n=== ${app.slug} ===`);

      await page.goto(`${baseUrl}?lang=zh&tab=apps&app=${encodeURIComponent(id)}`);
      await page.waitFor(`document.documentElement.lang === 'zh-CN' && document.body.dataset.ready === '1' && document.body.dataset.selectedId === '${id}' && document.body.dataset.previewState === 'ready'`, 25000, `${app.slug} preview ready`);
      await page.evaluate("Object.keys(localStorage).filter((k) => k.startsWith('sfweb:')).forEach((k) => localStorage.removeItem(k)); true");
      // 重新载入以获得干净的 localStorage 播放状态（固定中文，避免上一条英文用例的站点偏好残留）
      await page.goto(`${baseUrl}?lang=zh&tab=apps&app=${encodeURIComponent(id)}`);
      await page.waitFor(`document.documentElement.lang === 'zh-CN' && document.body.dataset.ready === '1' && document.body.dataset.selectedId === '${id}' && document.body.dataset.previewState === 'ready'`, 25000, `${app.slug} preview ready`);

      // 预览基础项（工作台 UI + iframe 内容）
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
        return {
          kind: document.body.dataset.kind, selected: document.body.dataset.selectedId, count: document.querySelector('#library-count').textContent.trim(),
          previewState: document.body.dataset.previewState, srcdocLen: s.length,
          title: d.title, lang: d.documentElement.lang, h1: d.querySelectorAll('h1').length,
          bodyLen: d.body.innerText.replace(/\\s+/g, ' ').trim().length,
          overflow: { iw: w.innerWidth, ih: w.innerHeight, sw: d.documentElement.scrollWidth },
          credit: d.querySelector('.sf-credit')?.textContent?.trim() || '',
          remote: /<script[^>]+src\\s*=\\s*["']https?:|<link[^>]+href\\s*=\\s*["']https?:|@import\\s+(?:url\\()?["']?https?:|fetch\\(\\s*["']https?:|url\\(\\s*["']?https?:/i.test(s),
          badBtn, badField, buttons: buttons.length, fields: fields.length,
          skip: !!d.querySelector('a.skip-link, [href="#main"], [class*="skip"]'),
          themeSwatches: swatches,
          hasMarker: s.includes(${JSON.stringify(app.marker)}),
        };
      })()`);
      entry.preview = base;
      add(`${app.slug} 预览：应用标签选中、srcdoc ${(base.srcdocLen / 1024).toFixed(1)}KB、同源渲染、无横向溢出、零远程引用、无障碍基本项、3 主题可选、含署名`,
        base.kind === 'apps' && base.selected === id && base.previewState === 'ready' && base.srcdocLen > 8000 && base.bodyLen > 60 && base.overflow.sw <= base.overflow.iw + 1 && base.remote === false && base.badBtn === 0 && base.badField === 0 && base.skip === true && base.h1 === 1 && base.credit.includes('SpecForge') && base.themeSwatches.length === 3 && base.hasMarker === true,
        `lang=${base.lang} title=${base.title} h1=${base.h1} btns=${base.buttons} fields=${base.fields} iw=${base.overflow.iw} sw=${base.overflow.sw} themes=${base.themeSwatches.join('/')} skip=${base.skip}`);
      await page.screenshot(path.join(SHOTS_DIR, `${app.slug}-zh.png`));

      // 交互
      const inter = await page.evaluate(`(async () => { const f = document.querySelector('#preview-frame'); const d = f.contentDocument; const w = f.contentWindow; ${INTERACTIONS[app.slug]} })()`, { awaitPromise: true });
      entry.interaction = inter;
      if (app.slug === 'pomodoro') {
        add('番茄钟交互：初始 25:00 → 开始后倒计时减少且按钮变“暂停” → 暂停恢复“开始” → 跳过到短休息 05:00 → 重置归零当前阶段',
          inter.time0 === '25:00' && inter.time1 !== inter.time0 && /^24:/.test(inter.time1) && inter.labelRunning === '暂停' && inter.ariaRunning === '暂停计时' && inter.labelPaused === '开始' && inter.phase === 'short' && inter.timeSkip === '05:00' && inter.pill === '短休息' && inter.timeReset === '05:00',
          JSON.stringify(inter));
      } else if (app.slug === 'unit-converter') {
        add('单位换算交互：切温度 → 100°C = 212°F 并显示公式 → 交换为 °F→°C ≈ 37.78 → 非法输入报错并显示 — → 复制/分享按钮均给出明确提示（无剪贴板权限时降级为手动复制提示，不静默失败）',
          inter.res1 === '212' && inter.unit1 === '°F' && inter.formula1.includes('°F = °C × 9/5 + 32') && inter.from0 === 'c' && inter.to0 === 'f' && inter.from1 === 'f' && inter.to1 === 'c' && inter.res2.startsWith('37.7') && inter.unit2 === '°C' && inter.errHidden === false && inter.resBad === '—' && /复制/.test(inter.toastCopy) && /分享/.test(inter.toastShare),
          JSON.stringify(inter));
      } else if (app.slug === 'flashcards') {
        add('闪卡记忆交互：翻面 aria-pressed=true → 标记认识掌握度 1/12 且自动进入下一张 → 上一张返回 → 洗牌 → 重置归零 0/12 与今日 0/10',
          inter.pressed0 === 'false' && inter.pressed1 === 'true' && inter.mastery1 === '1 / 12' && inter.front1 !== inter.front0 && inter.frontBack === inter.front0 && inter.masteryReset === '0 / 12' && inter.dailyReset === '0 / 10' && inter.noteShuffle.length > 0,
          JSON.stringify(inter));
        // CSV 导出下载校验
        await page.evaluate("document.querySelector('#preview-frame').contentDocument.getElementById('exportBtn').click(); true");
        const csvPath = await waitDownload(dlDir, 'flashcards-web.csv', 15000);
        const csv = (await fsp.readFile(csvPath, 'utf8')).replace(/^\uFEFF/, '');
        const csvLines = csv.split(/\r?\n/).filter(Boolean);
        let noteExport = '';
        try { noteExport = await page.evaluate("document.querySelector('#preview-frame').contentDocument.getElementById('note').textContent.trim()"); } catch { /* 已切换 */ }
        entry.csv = { bytes: Buffer.byteLength(csv), lines: csvLines.length, header: csvLines[0], note: noteExport };
        add('闪卡记忆 CSV 导出：真实下载 13 行（表头 + 12 张卡）、UTF-8 BOM、含 mastered 列、提示“卡组已导出为 CSV”',
          csvLines.length === 13 && csvLines[0] === 'id,front,back,mastered' && csv.includes('"w1"') && noteExport.includes('CSV'),
          `${csvLines.length} 行 · ${noteExport}`);
      } else if (app.slug === 'event-landing') {
        add('活动落地页交互：倒计时数字正常显示 → 点击 CTA 打开报名弹窗（含标题）→ 关闭按钮收起 → 议程 ≥ 3 条',
          /^\d{2,3}$/.test(inter.cdD) && inter.cdGridHidden === false && inter.openAfterCta === true && inter.dialogTitle.length > 0 && inter.openAfterClose === false && inter.agendaItems >= 3,
          JSON.stringify(inter));
        await page.evaluate("document.querySelector('#preview-frame').contentDocument.getElementById('calendarBtn').click(); true");
        const icsPath = await waitDownload(dlDir, 'event.ics', 15000);
        const ics = await fsp.readFile(icsPath, 'utf8');
        add('活动落地页 ICS 日历下载：含 VCALENDAR / VEVENT / DTSTART:20270618T193000 / 场地',
          ics.includes('BEGIN:VCALENDAR') && ics.includes('BEGIN:VEVENT') && ics.includes('DTSTART:20270618T193000') && ics.includes('LOCATION:West Bund Dome'),
          `${Buffer.byteLength(ics)}B`);
        await page.evaluate("document.querySelector('#preview-frame').contentDocument.getElementById('posterBtn').click(); true");
        const posterPath = await waitDownload(dlDir, 'event-poster.png', 20000);
        const poster = await fsp.readFile(posterPath);
        add('活动落地页海报 PNG 下载：真实 Canvas 导出、PNG 签名正确、体积 > 10KB',
          poster.length > 10000 && poster[0] === 0x89 && poster.subarray(1, 4).toString('latin1') === 'PNG',
          `${(poster.length / 1024).toFixed(1)}KB`);
      } else if (app.slug === 'white-noise') {
        add('白噪音机交互：播放后进入播放态（按钮变暂停 / 状态“播放中” / 计时显示）→ 切换声源生效 → 叠加图层显示混音 → 切换音量档位 → 再点停止',
          inter.playing === true && inter.labelWhilePlaying === '暂停' && inter.statusPlaying.includes('播放中') && /^\d{2}:\d{2}$/.test(inter.timerText) && !!inter.otherSound && inter.sound1 !== inter.sound0 && inter.pressedNew === 'true' && !!inter.layerChosen && inter.heroMix.includes('混音') && inter.pressedVol === 'true' && inter.stopped === true,
          JSON.stringify(inter));
        await sleep(450);
      } else if (app.slug === 'cover-studio') {
        add('封面排版器渲染：默认 4:5、1080×1350 SVG、含 kicker 文案与 viewBox',
          inter.ratio === '4:5' && inter.w === '1080' && inter.h === '1350' && inter.hasKicker === true && !!inter.viewBox,
          JSON.stringify(inter).slice(0, 240));
        await page.evaluate("document.querySelector('#preview-frame').contentDocument.getElementById('svgBtn').click(); true");
        const svgPath = await waitDownload(dlDir, 'cover-4x5-editorial.svg', 15000);
        const svg = await fsp.readFile(svgPath, 'utf8');
        add('封面排版器 SVG 导出下载：真实文件含 <svg / viewBox / 1080×1350 / kicker 文案 / 内联样式',
          svg.includes('<svg') && svg.includes('viewBox="0 0 1080 1350"') && svg.includes('SPECFORGE PRESENTS') && svg.length > 3000,
          `${(svg.length / 1024).toFixed(1)}KB`);
        await page.evaluate("document.querySelector('#preview-frame').contentDocument.getElementById('pngBtn').click(); true");
        const coverPngPath = await waitDownload(dlDir, 'cover-4x5-editorial.png', 25000);
        const coverPng = await fsp.readFile(coverPngPath);
        add('封面排版器 PNG 导出下载：Canvas 光栅化成功、PNG 签名正确、体积 > 15KB',
          coverPng.length > 15000 && coverPng[0] === 0x89 && coverPng.subarray(1, 4).toString('latin1') === 'PNG',
          `${(coverPng.length / 1024).toFixed(1)}KB`);
      } else if (app.slug === 'countdown') {
        add('倒计时与纪念日交互：主日期实时倒数（天/时）→ 添加“Summer Trip”后切为当前并写入本地存储 → 切回主日期 → 分享文案给出明确提示',
          inter.label0 === 'Launch Day' && /^\d+$/.test(inter.days0) && Number(inter.days0) >= 1 && /^\d{2}$/.test(inter.hours0) && inter.targetText.includes('目标时间') && inter.list0 === 1 && inter.empty0 === false && inter.label1 === 'Summer Trip' && inter.list1 === 2 && inter.activeId.startsWith('m') && inter.msg === '已添加纪念日' && inter.empty1 === true && inter.storedKeys.length >= 1 && inter.label2 === 'Launch Day' && inter.shareToast.includes('分享文案'),
          JSON.stringify(inter).slice(0, 460));
      } else if (app.slug === 'quiz') {
        add('随堂测验交互：开始后进入第 1 / 5 题 → 连答 5 题正确 → 结果页 100% 已通过、5 / 5、5 条回顾、历史最佳与本地存储写入',
          inter.startHidden === true && inter.qCounter0.includes('第 1 / 5') && inter.qText0.length > 4 && inter.steps === 5 && inter.resultHidden === false && inter.score === '100%' && inter.verdict === '已通过' && inter.detail.includes('5 / 5') && inter.review === 5 && inter.best.includes('100%') && inter.storedKeys.length >= 1,
          JSON.stringify(inter).slice(0, 420));
        await page.evaluate("document.querySelector('#preview-frame').contentDocument.getElementById('exportBtn').click(); true");
        const quizCsvPath = await waitDownload(dlDir, 'quiz-results.csv', 15000);
        const quizCsv = (await fsp.readFile(quizCsvPath, 'utf8')).replace(/^\uFEFF/, '');
        const quizCsvLines = quizCsv.split(/\r?\n/).filter(Boolean);
        add('随堂测验 CSV 导出：真实下载 6 行（表头 + 5 题）、UTF-8 BOM、含 is_correct 列且 5 题全为 yes',
          quizCsvLines.length === 6 && quizCsvLines[0] === '"question","selected","correct","is_correct","explanation"' && (quizCsv.match(/"yes"/g) || []).length === 5 && quizCsv.includes('gap'),
          `${quizCsvLines.length} 行 · ${Buffer.byteLength(quizCsv)}B`);
        const retry = await page.evaluate(`(async () => { const d = document.querySelector('#preview-frame').contentDocument; d.getElementById('retryBtn').click(); await new Promise((r) => setTimeout(r, 100)); const qView = d.getElementById('quizView').hidden === false; const wrong = d.querySelector('#opts .opt[data-correct="false"]'); wrong.click(); await new Promise((r) => setTimeout(r, 60)); const fb = d.getElementById('feedback').className; const hasCorrectMarked = d.querySelectorAll('#opts .opt.correct').length === 1; return { qView, fb, hasCorrectMarked }; })()`, { awaitPromise: true });
        add('随堂测验重试：再来一轮回到第 1 题，答错时反馈标红且同时标出正确答案',
          retry.qView === true && retry.fb.includes('bad') && retry.hasCorrectMarked === true, JSON.stringify(retry));
      } else if (app.slug === 'invitation') {
        add('电子邀请函交互：姓名/时间/地点/倒数正常 → 填写 RSVP（Ada · 2 位宾客）保存到本地并显示确认 → 分享文案提示',
          inter.names0 === 'Lin & Yu' && inter.date0.includes('2027') && inter.venue0.includes('Garden Hall') && /^\d+ 天后相见$/.test(inter.days0) && inter.rsvpHidden0 === true && inter.rsvpHidden1 === false && inter.rsvpText.includes('Ada') && inter.rsvpText.includes('2 位宾客') && inter.storedKeys.length >= 1 && inter.storedAda === true && inter.shareToast.includes('邀请文案'),
          JSON.stringify(inter).slice(0, 420));
        await page.evaluate("document.querySelector('#preview-frame').contentDocument.getElementById('posterBtn').click(); true");
        const invitePath = await waitDownload(dlDir, 'invitation-poster.png', 20000);
        const invitePng = await fsp.readFile(invitePath);
        add('电子邀请函 PNG 海报导出：真实 Canvas 导出、PNG 签名正确、体积 > 10KB',
          invitePng.length > 10000 && invitePng[0] === 0x89 && invitePng.subarray(1, 4).toString('latin1') === 'PNG',
          `${(invitePng.length / 1024).toFixed(1)}KB`);
      } else if (app.slug === 'portfolio') {
        add('作品集交互：默认 3 张项目卡 → 按“系统”筛选剩 1 张 → 打开 Atlas 详情弹窗（3 条成果）→ Esc 关闭 → 恢复全部 → 收藏 Northwind 写入本地与计数 → 分享/复制邮箱提示',
          inter.cards0 === 3 && inter.count0.includes('3 / 3') && inter.saved0 === '0 个收藏' && inter.filtered === 1 && inter.activeChip === 'system' && inter.modalOpen === true && inter.modalTitle === 'Atlas 设计系统' && inter.outcomes === 3 && inter.modalClosed === true && inter.cardsAll === 3 && inter.saved1 === '1 个收藏' && inter.savedPressed === 'true' && inter.storedKeys.length >= 1 && inter.storedSaved === true && inter.shareToast.includes('简介') && inter.emailToast.includes('hello@averychen.design'),
          JSON.stringify(inter).slice(0, 480));
      } else if (app.slug === 'split-bill') {
        add('分账器交互：268 元 4 人默认每人 73.70 → 改 300 元 4 人 82.50 → 加人到 5 人 66.00 → 减到 3 人 110.00（总额 330.00）→ 改名 Ava 同步明细 → 301 元取整 111.00 并说明 → 恢复 300 元并写入本地与复制摘要',
          inter.per0 === '73.70' && inter.list0 === 4 && inter.name0 === '成员 1' && inter.per300 === '82.50' && inter.people5 === '5 人' && inter.per5 === '66.00' && inter.people3 === '3 人' && inter.per3 === '110.00' && inter.grand3.includes('330.00') && inter.firstName === 'Ava' && inter.perRound === '111.00' && inter.roundNote.includes('取整') && inter.perFinal === '110.00' && inter.storedKeys.length >= 1 && inter.copyToast.includes('摘要'),
          JSON.stringify(inter).slice(0, 480));
        await page.evaluate("document.querySelector('#preview-frame').contentDocument.getElementById('csvBtn').click(); true");
        const splitCsvPath = await waitDownload(dlDir, 'split-bill.csv', 15000);
        const splitCsv = (await fsp.readFile(splitCsvPath, 'utf8')).replace(/^\uFEFF/, '');
        const splitLines = splitCsv.split(/\r?\n/).filter(Boolean);
        add('分账器 CSV 导出：真实下载 4 行（表头 + 3 人）、UTF-8 BOM、含 Ava / 110.00 / CNY 与总额小费列',
          splitLines.length === 4 && splitLines[0] === '"name","share","currency","total_with_tip","tip_percent"' && splitCsv.includes('"Ava"') && splitCsv.includes('"110.00"') && splitCsv.includes('"CNY"') && splitCsv.includes('"330.00"'),
          `${splitLines.length} 行 · ${Buffer.byteLength(splitCsv)}B`);
      } else if (app.slug === 'color-palette') {
        add('配色生成器交互：默认 5 色、#5B8DEF、邻近色 / 5 色 / HEX 标记、5 组对比度 → 点击色块复制提示 → 随机换色后色板变化 → 应用 #FF0000 必含纯红且仍 5 色 → 非法值保留原色板并提示 → 分享链接提示',
          inter.count0 === 5 && inter.base0 === '#5B8DEF' && inter.chips0.includes('邻近色') && inter.chips0.includes('5 色') && inter.chips0.includes('HEX') && inter.contrast0 === 5 && /已复制|色值/.test(inter.copyToast) && /^#[0-9A-F]{6}$/.test(inter.base1) && inter.base1 !== inter.base0 && inter.changed === true && inter.hex1.length === 5 && inter.base2 === '#FF0000' && inter.hex2.includes('#FF0000') && inter.count2 === 5 && inter.contrast1 === 5 && inter.invalidToast.includes('十六进制') && inter.count3 === 5 && inter.baseAfterInvalid === 'oops' && inter.shareToast.includes('分享链接'),
          JSON.stringify(inter).slice(0, 480));
        await page.evaluate("document.querySelector('#preview-frame').contentDocument.getElementById('svgBtn').click(); true");
        const palSvgPath = await waitDownload(dlDir, 'palette.svg', 15000);
        const palSvg = await fsp.readFile(palSvgPath, 'utf8');
        add('配色生成器 SVG 导出：真实文件含 <svg / viewBox 1200×460 / #F... 色块 / RGB 标注 / 内联样式',
          palSvg.includes('<svg') && palSvg.includes('viewBox="0 0 1200 460"') && palSvg.includes('#') && palSvg.includes('rgb(') && palSvg.length > 1200,
          `${(palSvg.length / 1024).toFixed(1)}KB`);
        await page.evaluate("document.querySelector('#preview-frame').contentDocument.getElementById('pngBtn').click(); true");
        const palPngPath = await waitDownload(dlDir, 'palette.png', 20000);
        const palPng = await fsp.readFile(palPngPath);
        add('配色生成器 PNG 导出：Canvas 光栅化成功、PNG 签名正确、体积 > 10KB',
          palPng.length > 10000 && palPng[0] === 0x89 && palPng.subarray(1, 4).toString('latin1') === 'PNG',
          `${(palPng.length / 1024).toFixed(1)}KB`);
      }

      // 本地存储能力：声明 storage 的应用在真实交互后必须写出 sfweb:<slug>: 命名空间的键
      const STORAGE_APPS = ['pomodoro', 'flashcards', 'white-noise', 'countdown', 'quiz', 'invitation', 'portfolio', 'split-bill'];
      if (STORAGE_APPS.includes(app.slug)) {
        const lsKeys = await page.evaluate(`Object.keys(document.querySelector('#preview-frame').contentWindow.localStorage).filter((k) => k.startsWith('sfweb:${app.slug}:')).sort()`);
        entry.storage = lsKeys;
        add(`${app.slug} 本地存储：真实交互后写入 sfweb:${app.slug}: 命名空间（${lsKeys.length} 个键）`,
          Array.isArray(lsKeys) && lsKeys.length >= 1, lsKeys.join(', ').slice(0, 220));
      }

      // 主题切换（paper）实时重渲染
      const seqBefore = await page.evaluate("Number(document.body.dataset.previewSeq)");
      await page.evaluate("document.querySelector('#inspector [data-theme-id=\"paper\"]').click(); true");
      await page.waitFor(`Number(document.body.dataset.previewSeq) > ${seqBefore} && document.body.dataset.previewState === 'ready'`, 15000, `${app.slug} theme paper`);
      await sleep(200);
      const themed = await page.evalJson(`(() => { const f = document.querySelector('#preview-frame'); const cs = f.contentWindow.getComputedStyle(f.contentDocument.documentElement); return { bg: cs.getPropertyValue('--bg').trim(), active: document.querySelector('#inspector [data-theme-id].is-active')?.dataset.themeId, seq: Number(document.body.dataset.previewSeq) }; })()`);
      entry.theme = themed;
      add(`${app.slug} 切换主题 paper：预览重渲染，--bg 变为纸感浅色且皮肤选中 paper`,
        themed.bg === '#f5f0e6' && themed.active === 'paper' && themed.seq > seqBefore,
        JSON.stringify(themed));

      // 工作台三种导出：single / pwa / static
      const exportInfo = {};
      entry.exports = exportInfo;
      const doExport = async (form) => {
        const beforeSeq = await page.evaluate("Number(document.body.dataset.exportSeq || 0)");
        await page.evaluate(`document.querySelector('[data-export="${form}"]').click(); true`);
        await page.waitFor(`document.body.dataset.exportState === 'done' && document.body.dataset.exportForm === '${form}'${form === 'single' ? '' : ''}`, 30000, `${app.slug} export ${form}`);
        return page.evalJson(`({ file: document.body.dataset.exportFile, bytes: Number(document.body.dataset.exportBytes) })`);
      };

      const exSingle = await doExport('single');
      const singlePath = await waitDownload(dlDir, exSingle.file);
      const singleBuf = await fsp.readFile(singlePath);
      const singleTxt = singleBuf.toString('utf8');
      exportInfo.single = { file: exSingle.file, bytes: singleBuf.length, reported: exSingle.bytes };
      add(`${app.slug} 单文件 HTML 导出：下载落盘、字节与回执一致、与预览同源、含应用名称与署名、无外部脚本/样式引用、≤300KB`,
        singleBuf.length === exSingle.bytes && singleTxt.toLowerCase().startsWith('<!doctype html>') && singleTxt.includes(app.marker) && singleTxt.includes(app.title) && singleTxt.includes('SpecForge') && singleTxt.includes('--bg:#f5f0e6') && !/<script[^>]+src=|<link[^>]+href=["']https?:/i.test(singleTxt) && singleBuf.length <= 300 * 1024,
        `${exSingle.file} ${(singleBuf.length / 1024).toFixed(1)}KB`);

      const exPwa = await doExport('pwa');
      const pwaPath = await waitDownload(dlDir, exPwa.file);
      const pwaBuf = await fsp.readFile(pwaPath);
      // 稳定快照：供 probe-device-acceptance 的 --app 独立窗口 standalone 实测复用（临时目录，不进仓库）
      const pwaSnapDir = process.env.WEBAPPS_PWA_SNAPSHOT ? path.resolve(process.env.WEBAPPS_PWA_SNAPSHOT) : path.join(os.tmpdir(), 'forge-pwa-snapshot');
      await fsp.mkdir(pwaSnapDir, { recursive: true });
      await fsp.copyFile(pwaPath, path.join(pwaSnapDir, `${app.slug}-pwa.zip`));
      const zipPwa = unzip(pwaBuf);
      const pwaIdx = zipPwa.get('index.html')?.data.toString('utf8') ?? '';
      const pwaManifest = JSON.parse(zipPwa.get('manifest.webmanifest')?.data.toString('utf8') || '{}');
      const pwaSw = zipPwa.get('sw.js')?.data.toString('utf8') ?? '';
      const pwaReadme = zipPwa.get('README.txt')?.data.toString('utf8') ?? '';
      const pwaAttr = zipPwa.get('ATTRIBUTION.txt')?.data.toString('utf8') ?? '';
      const pwaIcon192 = zipPwa.get('icons/icon-192.png')?.data;
      const pwaIcon512 = zipPwa.get('icons/icon-512.png')?.data;
      exportInfo.pwa = { file: exPwa.file, bytes: pwaBuf.length, reported: exPwa.bytes, entries: zipPwa.size };
      add(`${app.slug} PWA 套件 ZIP：index/manifest/sw/192+512 图标/README/ATTRIBUTION 齐全；manifest standalone + 相对 start_url；index 注册本地 sw.js；SW 预缓存；图标为合法 PNG；README/ATTRIBUTION 含 MIT + CC0-1.0`,
        pwaBuf.length === exPwa.bytes && ['index.html', 'manifest.webmanifest', 'sw.js', 'icons/icon-192.png', 'icons/icon-512.png', 'README.txt', 'ATTRIBUTION.txt'].every((n) => zipPwa.has(n)) &&
          pwaIdx.includes('serviceWorker.register("./sw.js")') && pwaIdx.includes('rel="manifest"') && pwaIdx.includes('./manifest.webmanifest') && pwaIdx.includes('name="theme-color"') && pwaIdx.includes('apple-mobile-web-app-capable') && pwaIdx.includes('--bg:#f5f0e6') && pwaManifest.display === 'standalone' && pwaManifest.start_url === './index.html' && pwaManifest.icons?.length === 2 && pwaManifest.theme_color === '#c4561f' &&
          pwaSw.includes('ASSETS') && pwaSw.includes("'./index.html'") && pwaSw.includes("'./icons/icon-512.png'") &&
          pwaIcon192 && pwaIcon192.length > 400 && pwaIcon192[0] === 0x89 && pwaIcon192.subarray(1, 4).toString('latin1') === 'PNG' &&
          pwaIcon512 && pwaIcon512.length > 1000 && pwaIcon512[0] === 0x89 &&
          pwaReadme.includes('MIT') && pwaReadme.includes('CC0-1.0') && pwaAttr.includes('MIT') && pwaAttr.includes('CC0-1.0'),
        `${exPwa.file} ${(pwaBuf.length / 1024).toFixed(1)}KB · ${zipPwa.size} 文件 · manifest="${pwaManifest.name}" theme=${pwaManifest.theme_color}`);

      // PWA 真实离线 + 设备仿真复验：本地静态托管 → SW 接管并缓存 → Chromium 可安装性 → standalone/reduced-motion 仿真 → 断网重载 → 真实触控点击
      {
        let pwaServer = null;
        let pwaPage = null;
        const pwaBuckets = { exceptions: [], consoleErrors: [], loadingFailed: [] };
        try {
          pwaServer = await serveZip(zipPwa);
          pwaPage = await openPage(conn, 'about:blank', { width: 390, height: 844, mobile: true, buckets: pwaBuckets });
          await pwaPage.s('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
          await pwaPage.goto(pwaServer.url, 1200);
          await pwaPage.waitFor(`document.readyState === 'complete' && !!document.querySelector('[${app.marker}]')`, 15000, `${app.slug} PWA online`);
          const swReg = await pwaPage.evaluate(`(async () => { const reg = await navigator.serviceWorker.ready; return { scope: reg.scope, active: !!reg.active, caches: await caches.keys() }; })()`, { awaitPromise: true });
          await pwaPage.waitFor('!!navigator.serviceWorker.controller', 10000, `${app.slug} PWA SW controller`);
          const cacheInfo = await pwaPage.evaluate(`(async () => { const keys = await caches.keys(); const c = await caches.open(keys[0]); return { keys, entries: (await c.keys()).map((r) => new URL(r.url).pathname) }; })()`, { awaitPromise: true });

          // Chromium 安装性 / Web App Manifest 校验（真实浏览器安装条件）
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
          add(`${app.slug} PWA 可安装性：Chromium Manifest 解析 0 错误 + getInstallabilityErrors 0 项（满足浏览器安装条件）`, okInstall,
            `errors=${JSON.stringify(installInfo.installabilityErrors)} manifestErrors=${JSON.stringify(installInfo.manifestErrors)} display=${installInfo.parsedDisplay || '-'} ${installInfo.error || ''}`);

          // prefers-reduced-motion 仿真：所有元素 animation / transition 时长降级至 ≤ 0.002s
          await pwaPage.s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
          const motion = await pwaPage.evaluate(`(() => { let maxA = 0, maxT = 0; for (const el of document.querySelectorAll('*')) { for (const p of [null, '::before', '::after']) { const cs = getComputedStyle(el, p); for (const v of cs.animationDuration.split(',')) maxA = Math.max(maxA, parseFloat(v) || 0); for (const v of cs.transitionDuration.split(',')) maxT = Math.max(maxT, parseFloat(v) || 0); } } return { reduce: matchMedia('(prefers-reduced-motion: reduce)').matches, maxAnimSec: maxA, maxTransitionSec: maxT }; })()`);
          await pwaPage.s('Emulation.setEmulatedMedia', { features: [] });
          entry.pwaMotion = motion;
          const okMotion = motion.reduce === true && motion.maxAnimSec <= 0.002 && motion.maxTransitionSec <= 0.002;
          add(`${app.slug} 减少动效仿真：prefers-reduced-motion 命中，全部元素 animation / transition ≤ 0.002s`, okMotion,
            `reduce=${motion.reduce} maxAnim=${motion.maxAnimSec}s maxTransition=${motion.maxTransitionSec}s`);

          await pwaPage.s('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
          await pwaPage.goto(pwaServer.url, 1000);
          await pwaPage.waitFor(`document.readyState === 'complete' && !!document.querySelector('[${app.marker}]')`, 12000, `${app.slug} PWA offline reload`);
          const offlineState = await pwaPage.evaluate(`(() => { const nav = performance.getEntriesByType('navigation')[0]; return { online: navigator.onLine, controller: !!navigator.serviceWorker.controller, marker: !!document.querySelector('[${app.marker}]'), title: document.title, textLen: document.body.innerText.trim().length, bg: getComputedStyle(document.body).backgroundColor, transferSize: nav ? nav.transferSize : -1, dclMs: nav ? Math.round(nav.domContentLoadedEventEnd) : -1, loadMs: nav ? Math.round(nav.loadEventEnd) : -1, domNodes: document.getElementsByTagName('*').length }; })()`);
          const okOffline = offlineState.online === false && offlineState.controller && offlineState.marker && offlineState.title.length > 0 && offlineState.textLen > 8 && offlineState.bg === 'rgb(245, 240, 230)' && offlineState.transferSize === 0 && offlineState.dclMs >= 0 && offlineState.dclMs < 3000 && pwaBuckets.exceptions.length === 0 && pwaBuckets.consoleErrors.length === 0;
          entry.pwaOffline = { ...offlineState, swScope: swReg.scope, swActive: swReg.active, cacheKeys: cacheInfo.keys, cached: cacheInfo.entries, buckets: pwaBuckets };
          add(`${app.slug} PWA 真实离线：Service Worker 接管并缓存 → 断网重新加载仍渲染完整应用（标题/主控件/纸感底色/0 异常）`, okOffline,
            `online=${offlineState.online} controller=${offlineState.controller} title="${offlineState.title}" cached=${cacheInfo.entries.length} transferSize=${offlineState.transferSize} dclMs=${offlineState.dclMs} exceptions=${pwaBuckets.exceptions.length} consoleErrors=${pwaBuckets.consoleErrors.length}`);

          // 真实触控：CDP touchStart/touchEnd 点击主控件，状态指纹必须发生变化
          const tcfg = TOUCH[app.slug];
          if (!tcfg) throw new Error(`missing TOUCH config: ${app.slug}`);
          if (tcfg.setup) await pwaPage.evaluate(tcfg.setup);
          const before = await pwaPage.evaluate(tcfg.read);
          const pos = await touchTap(pwaPage, tcfg.sel);
          const after = await pwaPage.evaluate(tcfg.read);
          const changed = JSON.stringify(before) !== JSON.stringify(after);
          const okSize = pos.w >= 24 && pos.h >= 24;
          entry.pwaTouch = { selector: tcfg.sel, before, after, changed, target: { w: Math.round(pos.w), h: Math.round(pos.h) }, okSize, x: Math.round(pos.x), y: Math.round(pos.y) };
          add(`${app.slug} 真实触控：CDP touchStart/touchEnd 命中主控件，状态由 ${JSON.stringify(before)} → ${JSON.stringify(after)}（触控目标 ${Math.round(pos.w)}×${Math.round(pos.h)}）`, changed && okSize,
            `selector=${tcfg.sel} before=${JSON.stringify(before)} after=${JSON.stringify(after)} target=${Math.round(pos.w)}×${Math.round(pos.h)} touched=(${Math.round(pos.x)},${Math.round(pos.y)})`);
        } catch (e) {
          entry.pwaOffline = { error: String(e).slice(0, 500), buckets: pwaBuckets };
          add(`${app.slug} PWA 设备仿真/离线复验`, false, String(e).slice(0, 300));
        } finally {
          try { if (pwaPage) await pwaPage.close(); } catch { /* ignore */ }
          try { if (pwaServer) await pwaServer.close(); } catch { /* ignore */ }
        }
      }

      const exStatic = await doExport('static');
      const staticPath = await waitDownload(dlDir, exStatic.file);
      const staticBuf = await fsp.readFile(staticPath);
      const zipStatic = unzip(staticBuf);
      const stIdx = zipStatic.get('index.html')?.data.toString('utf8') ?? '';
      const stReadme = zipStatic.get('README.txt')?.data.toString('utf8') ?? '';
      exportInfo.static = { file: exStatic.file, bytes: staticBuf.length, reported: exStatic.bytes, entries: zipStatic.size };
      add(`${app.slug} 静态站点包 ZIP：index/manifest/双图标/README/ATTRIBUTION、无 sw.js；index 不注册 Service Worker`,
        staticBuf.length === exStatic.bytes && ['index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'README.txt', 'ATTRIBUTION.txt'].every((n) => zipStatic.has(n)) && !zipStatic.has('sw.js') && !stIdx.includes('serviceWorker.register') && stIdx.includes(app.marker) && stReadme.includes('静态网站') && stReadme.includes('MIT'),
        `${exStatic.file} ${(staticBuf.length / 1024).toFixed(1)}KB · ${zipStatic.size} 文件`);

      // 英文模式：应用内 0 中文残留 + 工作台舞台/配置英文
      await page.goto(`${baseUrl}?lang=en&tab=apps&app=${encodeURIComponent(id)}`);
      await page.waitFor(`document.documentElement.lang === 'en' && document.body.dataset.ready === '1' && document.body.dataset.selectedId === '${id}' && document.body.dataset.previewState === 'ready'`, 25000, `${app.slug} en ready`);
      await sleep(250);
      const en = await page.evalJson(`(() => {
        const f = document.querySelector('#preview-frame'); const d = f.contentDocument;
        const cjkRe = /[\\u3400-\\u9fff]/;
        const cjkTags = (root) => { const out = []; for (const el of root.querySelectorAll('*')) { for (const n of el.childNodes) { if (n.nodeType === 3 && cjkRe.test(n.nodeValue || '')) out.push(el.tagName + '.' + (el.className || '').toString().slice(0, 20) + ': ' + n.nodeValue.trim().slice(0, 30)); } } return out.slice(0, 8); };
        return {
          iframeLang: d.documentElement.lang, iframeTitle: d.title,
          cjkIframe: cjkTags(d.body),
          cjkStage: cjkTags(document.querySelector('#stage-head')) || (cjkRe.test(document.querySelector('#stage-head').innerText) ? ['stage-head:' + document.querySelector('#stage-head').innerText.slice(0, 60)] : []),
          cjkInspector: cjkTags(document.querySelector('#inspector')),
          cjkLibrary: cjkTags(document.querySelector('#template-list')),
          stageTitle: document.querySelector('#stage-head h1')?.textContent?.trim(),
          count: document.querySelector('#library-count')?.textContent?.trim(),
          wireTitle: d.querySelector('h1')?.textContent?.trim(),
          wireCredit: d.querySelector('.sf-credit')?.textContent?.trim(),
        };
      })()`);
      entry.english = en;
      add(`${app.slug} 英文模式（?lang=en）：应用 html lang=en、标题/署名英文，应用内 / 舞台 / 配置面板 / 模板列表 0 中文残留`,
        en.iframeLang === 'en' && en.cjkIframe.length === 0 && en.cjkStage.length === 0 && en.cjkInspector.length === 0 && en.cjkLibrary.length === 0 && /apps/.test(en.count || '') && en.wireCredit.includes('Built with SpecForge'),
        `iframe="${en.iframeTitle}" h1="${en.wireTitle}" stage="${en.stageTitle}" cjk=${JSON.stringify({ iframe: en.cjkIframe, stage: en.cjkStage, insp: en.cjkInspector, lib: en.cjkLibrary })}`);
      // 离线单文件三视口（file://，独立 target，无网络）
      const fileUrl = pathToFileURL(singlePath).href;
      const vp = {};
      entry.viewports = vp;
      appBuckets.exceptions.length = 0;
      appBuckets.consoleErrors.length = 0;
      for (const [w, h, mobile] of [[390, 844, true], [768, 1024, true], [1440, 900, false]]) {
        await appPage.s('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile, screenWidth: w, screenHeight: h, screenOrientation: { type: mobile ? 'portraitPrimary' : 'landscapePrimary', angle: mobile ? 0 : 90 } });
        await appPage.goto(fileUrl);
        try { await appPage.waitFor("document.readyState === 'complete' && document.body && document.body.innerText.trim().length > 40", 8000, `file ${w}`); } catch { /* 下面统一记录 */ }
        await sleep(350);
        vp[String(w)] = await appPage.evalJson(`(() => ({ iw: innerWidth, ih: innerHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, title: document.title, textLen: document.body.innerText.trim().length, h1: document.querySelector('h1')?.textContent?.trim() || '', crash: document.body.innerText.includes('Error') ? document.body.innerText.slice(0, 120) : '' }))()`);
      }
      add(`${app.slug} 导出单文件离线 file:// 三视口（390×844 / 768×1024 / 1440×900）：无横向溢出、标题与正文渲染、无崩溃文案、0 异常`,
        ['390', '768', '1440'].every((k) => vp[k] && vp[k].sw <= vp[k].iw + 1 && vp[k].textLen > 40 && vp[k].title.length > 0 && vp[k].h1.length > 0 && !vp[k].crash) && appBuckets.exceptions.length === 0 && appBuckets.consoleErrors.length === 0,
        JSON.stringify(vp).slice(0, 420) + ` ex=${appBuckets.exceptions.length} ce=${appBuckets.consoleErrors.length}`);

      // 每个应用的 0 异常
      entry.errors = { exceptions: [...buckets.exceptions], consoleErrors: [...buckets.consoleErrors] };
      add(`${app.slug} 全程 0 未捕获异常 / 0 控制台错误`, buckets.exceptions.length === 0 && buckets.consoleErrors.length === 0, `ex=${buckets.exceptions.length} ce=${buckets.consoleErrors.length}${buckets.exceptions.concat(buckets.consoleErrors).slice(0, 2).join(' | ')}`);
    }

    // ── 48 个 Curio 应用（数据驱动通用 harness，与旧 12 同一报告/同一浏览器）──
    // 统一 PWA ZIP 快照目录：默认写到系统临时目录，供 probe-curio-device 的 --app standalone 实测复用
    if (!process.env.WEBAPPS_PWA_SNAPSHOT) process.env.WEBAPPS_PWA_SNAPSHOT = path.join(os.tmpdir(), 'forge-pwa-snapshot');
    const curioContracts = await loadCurioContracts(REPO_ROOT);
    const curioCtx = { page, appPage, conn, baseUrl, shotsDir: SHOTS_DIR, add, report, openPage, unzip, sleep, buckets, appBuckets, dlDir, waitDownload, serveZip, touchTap };
    for (const contract of curioContracts) await runCurioApp(curioCtx, contract);

    // Web AppSpec 制作档案（中文 + 英文）
    console.log('\n=== AppSpec (web) ===');
    await page.goto(`${baseUrl}?lang=zh&tab=apps&app=web%3Apomodoro`);
    await page.waitFor("document.documentElement.lang === 'zh-CN' && document.body.dataset.ready === '1' && document.body.dataset.selectedId === 'web:pomodoro' && document.body.dataset.specState === 'ready'", 25000, 'web AppSpec ready');
    await page.evaluate("document.querySelector('[data-testid=\"open-gamespec\"]').click(); true");
    await page.waitFor("document.body.dataset.specModal === 'open' && document.querySelectorAll('#spec-modal .spec-node').length > 0", 8000, 'web AppSpec modal');
    const specZh = await page.evalJson(`(() => { const m = document.querySelector('#spec-modal'); return { nodes: m.querySelectorAll('.spec-node').length, gates: m.querySelectorAll('.spec-gate').length, gatePass: m.querySelectorAll('.spec-gate--pass').length, unverified: m.querySelectorAll('.spec-unverified li').length, sources: m.querySelectorAll('.spec-sources li').length, title: document.querySelector('#spec-head h2')?.textContent?.replace(/\\s+/g, ' ').trim(), text: m.innerText.replace(/\\s+/g, ' '), archiveNote: m.innerText.includes('归档保留原文') }; })()`);
    add('Web AppSpec（中文）：番茄钟 6 节点 / 4 门禁全 pass / 2 条未验证声明 / 5 个来源 / 含能力声明门禁 / 无“归档保留原文”提示（已双语）',
      specZh.nodes === 6 && specZh.gates === 4 && specZh.gatePass === 4 && specZh.unverified === 2 && specZh.sources === 5 && specZh.archiveNote === false && specZh.text.includes('应用运行时') && specZh.text.includes('能力声明门禁') && specZh.text.includes('MIT'),
      `${specZh.title} | 节点 ${specZh.nodes} · 门禁 ${specZh.gates}/${specZh.gatePass} · 未验证 ${specZh.unverified} · 来源 ${specZh.sources}`);
    await page.screenshot(path.join(SHOTS_DIR, 'web-appspec-zh.png'));
    await page.evaluate("document.querySelector('#spec-close').click(); true");

    await page.goto(`${baseUrl}?lang=en&tab=apps&app=web%3Apomodoro`);
    await page.waitFor("document.documentElement.lang === 'en' && document.body.dataset.ready === '1' && document.body.dataset.selectedId === 'web:pomodoro' && document.body.dataset.specState === 'ready'", 25000, 'web AppSpec en ready');
    await page.evaluate("document.querySelector('[data-testid=\"open-gamespec\"]').click(); true");
    await page.waitFor("document.body.dataset.specModal === 'open' && document.querySelectorAll('#spec-modal .spec-node').length > 0", 8000, 'web AppSpec en modal');
    const specEn = await page.evalJson(`(() => { const m = document.querySelector('#spec-modal'); const cjk = (m.innerText.match(/[\\u3400-\\u9fff]/g) || []).length; return { title: document.querySelector('#spec-head h2')?.textContent?.replace(/\\s+/g, ' ').trim(), cjk, archiveNote: m.innerText.includes('归档保留原文'), nodes: m.querySelectorAll('.spec-node').length, gatePass: m.querySelectorAll('.spec-gate--pass').length, enTitle: /Template manifest/.test(m.innerText), enGate: /Manifest validated/.test(m.innerText), enUnverified: /PWA install and offline relaunch/.test(m.innerText), text: m.innerText.replace(/\\s+/g, ' ') }; })()`);
    add('Web AppSpec（英文）：弹窗内 0 中文、标题/节点/门禁/未验证声明全英文、6 节点 4 门禁 pass、含能力声明门禁、无归档提示',
      specEn.cjk === 0 && specEn.archiveNote === false && specEn.nodes === 6 && specEn.gatePass === 4 && specEn.enTitle && specEn.enGate && specEn.enUnverified && /Capability declaration gate/.test(specEn.text || '') && /Pomodoro/.test(specEn.title || ''),
      JSON.stringify(specEn));
    await page.screenshot(path.join(SHOTS_DIR, 'web-appspec-en.png'));
    await page.evaluate("document.querySelector('#spec-close').click(); true");

    report.console = { exceptions: buckets.exceptions, consoleErrors: buckets.consoleErrors.filter((t) => !/favicon/i.test(t)) };
    add('工作台 Web 应用探针全程零未捕获异常 / 零控制台错误', report.console.exceptions.length === 0 && report.console.consoleErrors.length === 0, `ex=${report.console.exceptions.length} ce=${report.console.consoleErrors.length}`);
    await page.close();
    await appPage.close();
    await fsp.rm(dlDir, { recursive: true, force: true }).catch(() => {});
  });
} catch (err) {
  failed += 1;
  add('Web 应用探针未抛异常', false, err instanceof Error ? (err.stack ?? err.message) : String(err));
} finally {
  if (server) await server.close();
}

report.finishedAt = new Date().toISOString();
report.total = checks.length;
report.passed = checks.filter((c) => c.ok).length;
report.failed = failed;
report.checks = checks;
await fsp.mkdir(path.dirname(REPORT), { recursive: true });
await fsp.writeFile(REPORT, JSON.stringify(report, null, 2));
console.log(`\n[probe-webapps] ${report.passed}/${report.total} 通过 → ${path.relative(REPO_ROOT, REPORT)}`);
process.exit(failed > 0 ? 1 : 0);
