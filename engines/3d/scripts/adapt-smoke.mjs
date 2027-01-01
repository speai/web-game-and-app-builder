#!/usr/bin/env node
// 0.5.0 屏幕适配与 App 观感实测（scripts/adapt-smoke.mjs）
// 依据 docs/02-旗舰质量契约.md：§5 23 视口矩阵 + 安全区内缩 + 3D 五探针（vframe / quality / contextlost / dispose / first-frame）
// + app-feel 14 项（manifest / standalone / fullscreen / no-scroll / no-zoom-no-select / safe-area / back→pause /
//   visibility pause / wake lock & haptics / offline PWA / touch ≥48px / splash & load / reduced-motion / 全屏一局 e2e）。
// 只驱动 apps/lane-runner/dist（先 vite build），零新增依赖（Node 22 全局 WebSocket 直连 CDP）。
// 输出：docs/probes/<日期>-lane-runner-adapt.json；有任意 flagged 时退出码 1。
// 用法：node scripts/adapt-smoke.mjs [--no-build] [--timeout-ms=420000]

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const EXPECTED_VERSION = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version;
const appDir = path.join(root, 'apps', 'lane-runner');
const distDir = path.join(appDir, 'dist');
const probesDir = path.join(root, 'docs', 'probes');

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 420000;
// 调试辅助：--only=matrix,safe,probes,appfeel 只跑某几段；--vp=name1,name2 只跑指定视口；partial 结果不覆盖正式报告
const onlyArg = [...args].find((a) => a.startsWith('--only='))?.slice(7) ?? null;
const onlySet = onlyArg ? new Set(onlyArg.split(',')) : null;
const vpArg = [...args].find((a) => a.startsWith('--vp='))?.slice(5) ?? null;
const vpSet = vpArg ? new Set(vpArg.split(',')) : null;
const want = (key) => !onlySet || onlySet.has(key);

function localDateStamp() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
const stamp = localDateStamp();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// 清单（与 2D 参考仓保持同名，便于跨仓对比）
// ---------------------------------------------------------------------------
const VIEWPORTS = [
  { name: 'iphone-se-320x568', w: 320, h: 568 },
  { name: 'android-360x640', w: 360, h: 640 },
  { name: 'iphone-15-390x844', w: 390, h: 844 },
  { name: 'promax-430x932', w: 430, h: 932 },
  { name: 'fold-cover-344x882', w: 344, h: 882 },
  { name: 'fold-inner-673x841', w: 673, h: 841 },
  { name: 'fold-inner-841x673-land', w: 841, h: 673 },
  { name: 'phone-land-844x390', w: 844, h: 390 },
  { name: 'legacy-land-480x320', w: 480, h: 320 },
  { name: 'iphone-se-land-568x320', w: 568, h: 320 },
  { name: 'iphone-8-land-667x375', w: 667, h: 375 },
  { name: 'iphone-x-land-812x375', w: 812, h: 375 },
  { name: 'promax-land-932x430', w: 932, h: 430 },
  { name: 'fold-cover-land-882x344', w: 882, h: 344 },
  { name: 'ipad-mini-744x1133', w: 744, h: 1133 },
  { name: 'ipad-mini-land-1133x744', w: 1133, h: 744 },
  { name: 'ipad-768x1024', w: 768, h: 1024 },
  { name: 'ipad-1024x768-land', w: 1024, h: 768 },
  { name: 'ipad-820x1180', w: 820, h: 1180 },
  { name: 'ipad-1180x820-land', w: 1180, h: 820 },
  { name: 'ipad-pro11-834x1194', w: 834, h: 1194 },
  { name: 'ipad-pro129-1024x1366', w: 1024, h: 1366 },
  { name: 'ipad-pro129-land-1366x1024', w: 1366, h: 1024 },
];

const SAFE_PROFILES = [
  { name: 'safe-notch-390x844', w: 390, h: 844, top: 47, right: 0, bottom: 34, left: 0 },
  { name: 'safe-notch-844x390-land', w: 844, h: 390, top: 0, right: 47, bottom: 21, left: 47 },
  { name: 'safe-ipad-820x1180', w: 820, h: 1180, top: 24, right: 0, bottom: 20, left: 0 },
];

const SHEET_VIEWPORTS = [
  { name: 'iphone-15-390x844', w: 390, h: 844 },
  { name: 'iphone-se-320x568', w: 320, h: 568 },
  { name: 'phone-land-844x390', w: 844, h: 390 },
  { name: 'legacy-land-480x320', w: 480, h: 320 },
  { name: 'ipad-820x1180', w: 820, h: 1180 },
];

const ALLOWED_CONSOLE = [/Fullscreen request denied/i, /fullscreen/i, /Permissions policy/i, /AudioContext was not allowed to start/i];
const ALLOWED_CONSOLE_STRICT = (text) => ALLOWED_CONSOLE.some((re) => re.test(text));

// ---------------------------------------------------------------------------
// 无头 Edge / 静态服务 / CDP
// ---------------------------------------------------------------------------
function findEdge() {
  const candidates = [
    process.env.EDGE_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ].filter(Boolean);
  for (const c of candidates) if (existsSync(c)) return c;
  throw new Error('未找到 Edge（可用 EDGE_PATH 指定 msedge.exe 路径）');
}

function mimeFor(file) {
  const ext = path.extname(file).toLowerCase();
  switch (ext) {
    case '.html': return 'text/html; charset=utf-8';
    case '.js': case '.mjs': return 'text/javascript; charset=utf-8';
    case '.css': return 'text/css; charset=utf-8';
    case '.json': return 'application/json; charset=utf-8';
    case '.webmanifest': return 'application/manifest+json; charset=utf-8';
    case '.glb': return 'model/gltf-binary';
    case '.ktx2': return 'image/ktx2';
    case '.png': return 'image/png';
    case '.jpg': case '.jpeg': return 'image/jpeg';
    case '.webp': return 'image/webp';
    case '.mp3': return 'audio/mpeg';
    case '.wasm': return 'application/wasm';
    case '.svg': return 'image/svg+xml';
    default: return 'application/octet-stream';
  }
}

function startStaticServer(dir) {
  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (url.pathname === '/favicon.ico') { res.writeHead(204); res.end(); return; }
      let rel = decodeURIComponent(url.pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.resolve(dir, `.${rel}`);
      if (file !== dir && !file.startsWith(dir + path.sep)) { res.writeHead(403); res.end('forbidden'); return; }
      if (!existsSync(file) || !statSync(file).isFile()) { res.writeHead(404); res.end('nf'); return; }
      const data = readFileSync(file);
      res.writeHead(200, { 'content-type': mimeFor(file), 'cache-control': 'no-store', 'content-length': data.byteLength });
      res.end(data);
    } catch (error) {
      res.writeHead(500);
      res.end(String(error));
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({ server, port: address.port, url: `http://127.0.0.1:${address.port}/` });
    });
  });
}

class CdpConnection {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.nextId = 1; this.pending = new Map(); this.handlers = []; this.ws = null; }
  open() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      const timer = setTimeout(() => reject(new Error('CDP WebSocket open timeout')), 15000);
      ws.addEventListener('open', () => { clearTimeout(timer); resolve(); });
      ws.addEventListener('error', (event) => { clearTimeout(timer); reject(new Error(`CDP WebSocket error: ${event.message ?? 'unknown'}`)); });
      ws.addEventListener('message', (event) => {
        let message;
        try { message = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data)); } catch { return; }
        if (typeof message.id === 'number') {
          const pending = this.pending.get(message.id);
          if (!pending) return;
          this.pending.delete(message.id);
          clearTimeout(pending.timer);
          if (message.error) pending.reject(new Error(`${pending.method}: ${message.error.message ?? JSON.stringify(message.error)}`));
          else pending.resolve(message.result ?? {});
        } else for (const handler of this.handlers) handler(message);
      });
    });
  }
  onEvent(handler) { this.handlers.push(handler); }
  send(method, params = {}, sessionId, timeoutMs = 30000) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer, method });
      this.ws.send(JSON.stringify(payload));
    });
  }
  close() { try { this.ws?.close(); } catch { /* ignore */ } }
}

function launchEdge(edgePath, profileDir) {
  const edgeArgs = [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking',
    '--disable-component-update', '--disable-sync', '--disable-translate', '--hide-scrollbars', '--mute-audio',
    '--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--autoplay-policy=no-user-gesture-required',
    '--window-size=430,932', '--lang=zh-CN', 'about:blank',
  ];
  const proc = spawn(edgePath, edgeArgs, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  let stderrBuf = '';
  const wsUrlPromise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Edge 未在 25s 内报告 DevTools 地址。stderr: ${stderrBuf.slice(-800)}`)), 25000);
    proc.stderr.setEncoding('utf8');
    proc.stderr.on('data', (chunk) => {
      stderrBuf = (stderrBuf + chunk).slice(-16000);
      const match = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
    proc.once('error', (error) => { clearTimeout(timer); reject(error); });
    proc.once('exit', (code) => { clearTimeout(timer); reject(new Error(`Edge 提前退出 code=${code}。stderr: ${stderrBuf.slice(-800)}`)); });
  });
  return { proc, wsUrlPromise };
}

// ---------------------------------------------------------------------------
// 页面内探针脚本（纯函数式 IIFE，返回 JSON 可序列化对象）
// ---------------------------------------------------------------------------
const RECT_HELPER = `
  const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), r: Math.round(r.right), b: Math.round(r.bottom) }; };
  const vis = (el) => { if (!el) return false; const cs = getComputedStyle(el); const r = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05 && r.width > 0 && r.height > 0; };
  const label = (el) => ((el.getAttribute && (el.getAttribute('aria-label') || el.dataset.cmd)) || el.textContent || el.className || el.tagName || '').toString().trim().replace(/\\s+/g, ' ').slice(0, 24);
`;

const MENU_PROBE = `(() => {
  const vw = innerWidth, vh = innerHeight, doc = document.documentElement, app = document.getElementById('app');
  ${RECT_HELPER}
  const screen = document.getElementById('screen-menu');
  const scope = screen || document;
  const ctrls = [...scope.querySelectorAll('button, [role="button"], [role="radio"], [role="tab"], .lr-mode')].filter(vis);
  const small = ctrls.filter((el) => { const r = el.getBoundingClientRect(); return r.width < 47.5 || r.height < 47.5; }).map((el) => { const r = el.getBoundingClientRect(); return { n: label(el), w: Math.round(r.width), h: Math.round(r.height) }; });
  const outside = ctrls.filter((el) => { const r = el.getBoundingClientRect(); return r.left < -1 || r.right > vw + 1 || r.top < -1 || r.bottom > vh + 1; }).map(label);
  const overlaps = [];
  for (let i = 0; i < ctrls.length; i++) for (let j = i + 1; j < ctrls.length; j++) {
    const a = ctrls[i], b = ctrls[j]; if (a.contains(b) || b.contains(a)) continue;
    const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
    const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left), oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
    if (ox > 2 && oy > 2) overlaps.push(label(a) + ' x ' + label(b));
  }
  const canvas = document.querySelector('#app canvas');
  const csApp = getComputedStyle(app), csBody = getComputedStyle(document.body), csHtml = getComputedStyle(doc);
  const stageEl = document.querySelector('.lr-stage');
  const metaV = document.querySelector('meta[name="viewport"]')?.getAttribute('content') ?? '';
  const ctxEv = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
  document.body.dispatchEvent(ctxEv);
  const gesEv = new Event('gesturestart', { cancelable: true });
  document.dispatchEvent(gesEv);
  const bootEl = document.getElementById('boot');
  return {
    vw, vh, dpr: Math.round(devicePixelRatio * 100) / 100,
    scrollW: doc.scrollWidth, scrollH: doc.scrollHeight,
    app: R(app), canvas: R(canvas),
    modes: [...document.querySelectorAll('#screen-menu .lr-mode')].filter(vis).map(R),
    topbar: [...document.querySelectorAll('#screen-menu .lr-chipbtn')].filter(vis).map(R),
    ctrlCount: ctrls.length, ctrlRects: ctrls.map((el) => ({ n: label(el), ...R(el) })), small, outside, overlaps,
    vfit: app.dataset.vfit ?? null, vframe: app.dataset.vframe ?? null, quality: app.dataset.quality ?? null,
    standalone: app.dataset.standalone ?? null, version: app.dataset.version ?? null,
    bootGone: !bootEl || bootEl.classList.contains('is-done') || getComputedStyle(bootEl).display === 'none',
    shell: {
      viewportMeta: metaV.includes('viewport-fit=cover') && metaV.includes('user-scalable=no') && metaV.includes('maximum-scale=1'),
      themeColor: !!document.querySelector('meta[name="theme-color"]'),
      iosMeta: !!document.querySelector('meta[name="apple-mobile-web-app-capable"]') && !!document.querySelector('link[rel="apple-touch-icon"]'),
      htmlLocked: csHtml.overflow === 'hidden' && (csHtml.overscrollBehavior === 'none' || csHtml.overscrollBehaviorY === 'none'),
      appFixed: csApp.position === 'fixed',
      noSelect: csBody.userSelect === 'none' || csApp.userSelect === 'none' || csHtml.userSelect === 'none',
      touchNone: stageEl ? getComputedStyle(stageEl).touchAction === 'none' : false,
      touchManip: csBody.touchAction.includes('manipulation')
    },
    contextMenuBlocked: ctxEv.defaultPrevented,
    gestureBlocked: gesEv.defaultPrevented,
  };
})()`;

const PLAY_PROBE = `(() => {
  const vw = innerWidth, vh = innerHeight, doc = document.documentElement, app = document.getElementById('app');
  ${RECT_HELPER}
  const btns = [...document.querySelectorAll('.lr-tbtn')].filter(vis).map((el) => ({ cmd: el.dataset.cmd || label(el), ...R(el) }));
  const pauseEl = document.querySelector('.lr-hud2__pause');
  const hud = document.querySelector('.lr-hud2');
  const st = window.__laneRunner.getState();
  return {
    vw, vh, scrollW: doc.scrollWidth, scrollH: doc.scrollHeight,
    phase: st.phase, score: Number(st.score), dist: Number(st.dist),
    vfit: app.dataset.vfit ?? null, vframe: app.dataset.vframe ?? null, quality: app.dataset.quality ?? null,
    btns, pause: pauseEl && vis(pauseEl) ? R(pauseEl) : null,
    hudVisible: hud ? (vis(hud) || Number(getComputedStyle(hud).opacity) > 0.5) : false,
    hudTop: R(document.querySelector('.lr-hud2__top')),
    hudScore: R(document.querySelector('.lr-hud2__score')),
    hudBest: R(document.querySelector('.lr-hud2__best')),
    touchDisplay: (() => { const t = document.querySelector('.lr-touch'); return t ? getComputedStyle(t).display : null; })(),
  };
})()`;

const CANVAS_PROBE = `(() => {
  const c = document.querySelector('#app canvas');
  if (!c) return { ok: false, reason: 'no canvas' };
  const S = 48, t = document.createElement('canvas'); t.width = S; t.height = S;
  const ctx = t.getContext('2d', { willReadFrequently: true });
  try { ctx.drawImage(c, 0, 0, S, S); } catch (e) { return { ok: false, reason: String(e) }; }
  const d = ctx.getImageData(0, 0, S, S).data; const n = S * S;
  let sum = 0, sum2 = 0, nonBlack = 0; const buckets = new Set();
  for (let i = 0; i < n; i++) { const r = d[i*4], g = d[i*4+1], b = d[i*4+2]; const l = 0.2126*r + 0.7152*g + 0.0722*b; sum += l; sum2 += l*l; if (l > 10) nonBlack++; buckets.add(((r>>5)<<10) | ((g>>5)<<5) | (b>>5)); }
  const mean = sum / n, sd = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
  return { ok: true, mean: Math.round(mean*10)/10, sd: Math.round(sd*10)/10, buckets: buckets.size, nonBlack: Math.round(nonBlack/n*1000)/1000, cw: c.width, ch: c.height };
})()`;

const STATE_SNAP = `(() => {
  const s = window.__laneRunner.getState(); const st = window.__laneRunner.stageStats(); const app = document.getElementById('app');
  return {
    phase: s.phase, score: Number(s.score), sheet: s.sheet, fullscreen: s.fullscreen, standalone: s.standalone, fps: s.fps,
    quality: st ? st.quality : null, dpr: st ? Math.round(st.dpr * 100) / 100 : null,
    flags: st && st.postfxState ? st.postfxState.flags : null, postfx: st && st.postfxState ? !!st.postfxState.active : null,
    calls: st ? st.calls : null, triangles: st ? st.triangles : null, points: st ? st.points : null,
    datasetQuality: app.dataset.quality ?? null, vfit: app.dataset.vfit ?? null, vframe: app.dataset.vframe ?? null,
    datasetFullscreen: app.dataset.fullscreen ?? null, datasetStandalone: app.dataset.standalone ?? null,
    audio: s.audio ?? null,
  };
})()`;

const SAFE_PROBE = `(() => {
  const vw = innerWidth, vh = innerHeight, app = document.getElementById('app');
  ${RECT_HELPER}
  const cs = getComputedStyle(app);
  const px = (n) => { const v = parseFloat(cs.getPropertyValue(n)); return Number.isFinite(v) ? v : 0; };
  const safe = { top: px('--safe-top'), right: px('--safe-right'), bottom: px('--safe-bottom'), left: px('--safe-left') };
  const inSafe = (r) => r.x >= safe.left - 1 && r.r <= vw - safe.right + 1 && r.y >= safe.top - 1 && r.b <= vh - safe.bottom + 1;
  const ctrls = [...app.querySelectorAll('button, [role="button"], [role="radio"], .lr-mode, .lr-tbtn')].filter(vis);
  const all = ctrls.map((el) => ({ n: label(el), ...R(el) }));
  const bad = all.filter((r) => !inSafe(r));
  const frame = window.__laneRunner.frame();
  return {
    vw, vh, safe, total: all.length, badCount: bad.length, badSample: bad.slice(0, 6),
    vfit: app.dataset.vfit ?? null, vframe: app.dataset.vframe ?? null,
    frameSafe: frame ? { x: frame.safe.x, y: frame.safe.y, w: frame.safe.width, h: frame.safe.height } : null,
    frameOk: frame ? frame.ok : null, frameOutside: frame ? frame.outside : -1,
    hud: R(document.querySelector('.lr-hud2__top')), phase: window.__laneRunner.getState().phase,
  };
})()`;

const SHEET_PROBE = `(() => {
  const vw = innerWidth, vh = innerHeight;
  ${RECT_HELPER}
  const sheet = document.querySelector('.lr-sheet');
  if (!sheet || !vis(sheet)) return { ok: false, reason: 'sheet not visible' };
  const body = sheet.querySelector('.lr-sheet__body');
  const all = [...sheet.querySelectorAll('button, [role="button"], [role="switch"], [role="radio"], [role="tab"]')].filter(vis);
  // 抽屉可滚动：只对当前滚动视口内（不用滚动就能点到）的控件做 ≥48px / 出屏检查
  const clip = body ? body.getBoundingClientRect() : sheet.getBoundingClientRect();
  const inFold = (el) => { const r = el.getBoundingClientRect(); const cy = (r.top + r.bottom) / 2; return cy >= clip.top - 2 && cy <= clip.bottom + 2; };
  const ctrls = all.filter(inFold);
  const small = ctrls.filter((el) => { const r = el.getBoundingClientRect(); return r.width < 47.5 || r.height < 47.5; }).map((el) => { const r = el.getBoundingClientRect(); return { n: label(el), w: Math.round(r.width), h: Math.round(r.height) }; });
  const outside = ctrls.filter((el) => { const r = el.getBoundingClientRect(); return r.left < -1 || r.right > vw + 1 || r.top < -1 || r.bottom > vh + 1; }).map(label);
  // 全量（含滚动后可见）控件的最小尺寸也要 ≥48（滚动到底后检查）
  if (body) body.scrollTop = body.scrollHeight;
  const fold2 = [...sheet.querySelectorAll('button, [role="button"], [role="switch"], [role="radio"], [role="tab"]')].filter(vis).filter((el) => { const r = el.getBoundingClientRect(); const cy = (r.top + r.bottom) / 2; return cy >= clip.top - 2 && cy <= clip.bottom + 2; });
  const small2 = fold2.filter((el) => { const r = el.getBoundingClientRect(); return r.width < 47.5 || r.height < 47.5; }).map((el) => { const r = el.getBoundingClientRect(); return { n: label(el), w: Math.round(r.width), h: Math.round(r.height) }; });
  const outside2 = fold2.filter((el) => { const r = el.getBoundingClientRect(); return r.left < -1 || r.right > vw + 1 || r.top < -1 || r.bottom > vh + 1; }).map(label);
  for (const x of [...small, ...small2]) if (!small.some((y) => y.n === x.n)) small.push(x);
  for (const x of outside2) if (!outside.includes(x)) outside.push(x);
  return { ok: true, vw, vh, sheet: R(sheet), count: all.length, checked: ctrls.length + fold2.length, small, outside, bodyScrollable: body ? body.scrollHeight > body.clientHeight + 2 : false };
})()`;

// ---------------------------------------------------------------------------
// 主流程
// ---------------------------------------------------------------------------
async function main() {
  const tStart = Date.now();
  if (!noBuild) {
    const { build } = await import('vite');
    const t0 = Date.now();
    await build({ root: appDir, configFile: path.join(appDir, 'vite.config.ts'), logLevel: 'warn' });
    console.log(`[adapt] vite build ${Date.now() - t0}ms`);
  }
  if (!existsSync(path.join(distDir, 'index.html'))) throw new Error('缺少 apps/lane-runner/dist，请先构建');

  const edgePath = findEdge();
  const { server, url } = await startStaticServer(distDir);
  const profileDir = mkdtempSync(path.join(os.tmpdir(), 'g3d-lane-adapt-'));
  const edge = launchEdge(edgePath, profileDir);
  let conn = null;
  let exited = false;

  const exceptions = [];
  const consoleErrors = [];
  const checks = [];
  const state = { fatal: null };

  const check = (group, id, ok, detail = '') => {
    checks.push({ group, id, ok: !!ok, detail: String(detail) });
    console.log(`[adapt] ${ok ? 'PASS' : 'FAIL'} [${group}] ${id}${detail ? ` — ${detail}` : ''}`);
  };

  const hardTimer = setTimeout(() => { state.fatal = new Error(`adapt smoke 超时（${hardTimeoutMs}ms）`); conn?.close(); }, hardTimeoutMs);

  try {
    const wsUrl = await edge.wsUrlPromise;
    conn = new CdpConnection(wsUrl);
    await conn.open();
    const version = await conn.send('Browser.getVersion');

    const { targetId } = await conn.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await conn.send('Target.attachToTarget', { targetId, flatten: true });
    const s = (method, params, timeoutMs) => conn.send(method, params, sessionId, timeoutMs);

    conn.onEvent((message) => {
      if (message.sessionId !== sessionId || !message.method) return;
      if (message.method === 'Runtime.exceptionThrown') {
        const d = message.params?.exceptionDetails;
        exceptions.push({ at: Date.now() - tStart, text: (d?.exception?.description ?? d?.text ?? 'exception').slice(0, 400) });
      } else if (message.method === 'Runtime.consoleAPICalled' && message.params?.type === 'error') {
        const text = (message.params.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 400);
        consoleErrors.push({ at: Date.now() - tStart, text });
      } else if (message.method === 'Log.entryAdded' && message.params?.entry?.level === 'error') {
        const e = message.params.entry;
        consoleErrors.push({ at: Date.now() - tStart, text: `${e.source}: ${String(e.text).slice(0, 300)} ${e.url ?? ''}`.trim() });
      }
    });

    await s('Page.enable');
    await s('Runtime.enable');
    await s('Network.enable');
    await s('Log.enable');
    await s('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

    const evaluate = async (expression, { awaitPromise = false, timeoutMs = 30000, userGesture = false } = {}) => {
      const result = await s('Runtime.evaluate', { expression, awaitPromise, returnByValue: true, userGesture }, timeoutMs);
      if (result.exceptionDetails) {
        throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text ?? 'evaluate exception');
      }
      return result.result?.value;
    };
    const evalJson = async (expr) => {
      const raw = await evaluate(`JSON.stringify(${expr})`);
      return raw === undefined ? null : JSON.parse(raw);
    };
    const evalJsonAsync = async (expr) => {
      const raw = await evaluate(`(async () => JSON.stringify(await (${expr})))()`, { awaitPromise: true });
      return raw === undefined || raw === 'null' ? null : JSON.parse(raw);
    };
    let navCount = 0;
    const waitFor = async (predicate, timeoutMs, label = '') => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        if (state.fatal) throw state.fatal;
        const ok = await evaluate(`(()=>{try{return !!(${predicate});}catch(e){return false;}})()`).catch(() => false);
        if (ok) return true;
        await sleep(100);
      }
      throw new Error(`waitFor 超时（${label || predicate}，${timeoutMs}ms）`);
    };

    const setMetrics = async (w, h, dpr = 2) => {
      const land = w > h;
      await s('Emulation.setDeviceMetricsOverride', {
        width: w, height: h, deviceScaleFactor: dpr, mobile: true, screenWidth: w, screenHeight: h,
        screenOrientation: { type: land ? 'landscapePrimary' : 'portraitPrimary', angle: land ? 90 : 0 },
      });
    };

    const navigate = async (query = '') => {
      navCount += 1;
      await s('Page.navigate', { url: `${url}${query}` });
      await sleep(60);
    };

    const waitReady = async (timeoutMs = 25000) => {
      await waitFor("window.__laneRunner && window.__laneRunner.ready === true && document.getElementById('app')?.dataset.ready === '1'", timeoutMs, 'app ready');
    };

    const resetMedia = async () => {
      await s('Emulation.setEmulatedMedia', { features: [] }).catch(() => undefined);
    };

    // -------- 通用判定 --------
    const frameCheck = (frame) => {
      if (!frame || !Array.isArray(frame.corners) || frame.corners.length !== 8 || !frame.safe) {
        return { ok: false, bad: 8, badCorners: [{ reason: 'no frame report' }], safe: null, fov: null };
      }
      const sf = frame.safe; const tol = 0.75;
      let bad = 0; const badCorners = [];
      for (const c of frame.corners) {
        const inside = c.visible && c.x >= sf.x - tol && c.x <= sf.x + sf.width + tol && c.y >= sf.y - tol && c.y <= sf.y + sf.height + tol;
        if (!inside) { bad += 1; if (badCorners.length < 4) badCorners.push({ x: c.x, y: c.y, vis: c.visible }); }
      }
      return { ok: bad === 0 && frame.ok === true && frame.outside === 0, bad, badCorners, safe: sf, fov: frame.fov, outside: frame.outside };
    };
    const parseVFrame = (str) => {
      if (!str) return null;
      const p = String(str).split(',').map(Number);
      return p.length === 4 && p.every(Number.isFinite) ? { x: p[0], y: p[1], w: p[2], h: p[3] } : null;
    };
    const nearRect = (a, b, tol = 1.5) => !!a && !!b && Math.abs(a.x - b.x) <= tol && Math.abs(a.y - b.y) <= tol && Math.abs(a.w - b.w) <= tol && Math.abs(a.h - b.h) <= tol;
    const insideViewport = (r, vw, vh) => !!r && r.x >= -1 && r.y >= -1 && r.r <= vw + 1 && r.b <= vh + 1;

    const startRun = async (seed = 7) => {
      await evaluate(`window.__laneRunner.start('endless', { skipCountdown: true, seed: ${seed} })`);
      await waitFor("window.__laneRunner.getState().phase === 'playing'", 5000, 'phase=playing');
    };
    const backToMenu = async () => {
      await evaluate('window.__laneRunner.toMenu()').catch(() => undefined);
      await sleep(160);
    };

    // =========================================================================
    // A. 23 视口矩阵
    // =========================================================================
    const matrix = [];
    const matrixFlagged = matrix.filter((m) => m.issues.length);
    if (want('matrix')) {
    for (const vp of VIEWPORTS.filter((v) => !vpSet || vpSet.has(v.name))) {
      const issues = [];
      await resetMedia();
      await setMetrics(vp.w, vp.h, 2);
      const t0 = Date.now();
      await navigate('?probe=1&governor=0&capture=1');
      await waitReady();
      const loadMs = Date.now() - t0;
      await sleep(420);
      const menu = await evalJson(MENU_PROBE);
      const menuCanvas = await evalJson(CANVAS_PROBE);
      await startRun(11);
      await sleep(900);
      const play = await evalJson(PLAY_PROBE);
      const frame = await evalJson('window.__laneRunner.frame()');
      const playCanvas = await evalJson(CANVAS_PROBE);
      await backToMenu();
      const fc = frameCheck(frame);

      if (menu.scrollW > vp.w + 1 || menu.scrollH > vp.h + 1) issues.push({ code: 'no-scroll(menu)', detail: `scroll=${menu.scrollW}x${menu.scrollH}` });
      if (play.scrollW > vp.w + 1 || play.scrollH > vp.h + 1) issues.push({ code: 'no-scroll(play)', detail: `scroll=${play.scrollW}x${play.scrollH}` });
      if (!menu.canvas || Math.abs(menu.canvas.w - vp.w) > 1 || Math.abs(menu.canvas.h - vp.h) > 1) issues.push({ code: 'canvas-fill', detail: menu.canvas ? `${menu.canvas.w}x${menu.canvas.h}` : 'no canvas' });
      const modesBad = menu.modes.filter((r) => !insideViewport(r, vp.w, vp.h));
      if (menu.modes.length !== 3 || modesBad.length) issues.push({ code: 'menu-modes', detail: `count=${menu.modes.length} bad=${modesBad.length}` });
      if (menu.small.length) issues.push({ code: 'menu-small-ctrl', detail: JSON.stringify(menu.small.slice(0, 4)) });
      if (menu.outside.length) issues.push({ code: 'menu-ctrl-outside', detail: JSON.stringify(menu.outside.slice(0, 4)) });
      if (menu.overlaps.length) issues.push({ code: 'menu-ctrl-overlap', detail: JSON.stringify(menu.overlaps.slice(0, 4)) });
      if (play.phase !== 'playing' || !(play.score > 0)) issues.push({ code: 'play', detail: `phase=${play.phase} score=${play.score}` });
      const btnsBad = [];
      if (play.btns.length !== 4) btnsBad.push(`count=${play.btns.length}`);
      for (const b of play.btns) {
        if (b.w < 48 || b.h < 48) btnsBad.push(`${b.cmd}:${b.w}x${b.h}`);
        if (!insideViewport(b, vp.w, vp.h)) btnsBad.push(`${b.cmd}:outside`);
      }
      if (btnsBad.length) issues.push({ code: 'touch-buttons', detail: btnsBad.join(' ') });
      if (!play.hudVisible) issues.push({ code: 'hud-hidden', detail: `display=${play.touchDisplay}` });
      if (!play.pause) issues.push({ code: 'hud-pause', detail: 'pause button not visible' });
      else {
        if (play.pause.w < 48 || play.pause.h < 48) issues.push({ code: 'hud-pause-small', detail: `${play.pause.w}x${play.pause.h}` });
        if (!insideViewport(play.pause, vp.w, vp.h)) issues.push({ code: 'hud-pause-outside', detail: JSON.stringify(play.pause) });
      }
      for (const [k, r] of [['hudTop', play.hudTop], ['hudScore', play.hudScore], ['hudBest', play.hudBest]]) {
        if (!r) { if (k !== 'hudBest') issues.push({ code: `hud-${k}`, detail: 'missing' }); continue; }
        if (!insideViewport(r, vp.w, vp.h)) issues.push({ code: `hud-${k}-outside`, detail: JSON.stringify(r) });
      }
      if (!fc.ok || play.vfit !== 'ok') issues.push({ code: 'vframe', detail: `page=${play.vfit} bad=${fc.bad} corners=${JSON.stringify(fc.badCorners)}` });
      if (!(playCanvas.ok && playCanvas.sd >= 4 && playCanvas.buckets >= 8)) issues.push({ code: 'first-frame', detail: JSON.stringify(playCanvas) });
      if (loadMs > 3000) issues.push({ code: 'load-time', detail: `${loadMs}ms` });

      matrix.push({
        name: vp.name, w: vp.w, h: vp.h, dpr: menu.dpr, loadMs,
        menu: {
          scroll: [menu.scrollW, menu.scrollH], canvas: menu.canvas, modes: menu.modes.length, topbar: menu.topbar.length,
          ctrls: menu.ctrlCount, ctrlRects: menu.ctrlRects, small: menu.small, outside: menu.outside, overlaps: menu.overlaps,
          vfit: menu.vfit, vframe: menu.vframe, quality: menu.quality, version: menu.version, bootGone: menu.bootGone,
        },
        play: {
          phase: play.phase, score: play.score, dist: play.dist, hudVisible: play.hudVisible, touchDisplay: play.touchDisplay,
          btns: play.btns, pause: play.pause, hudTop: play.hudTop, hudScore: play.hudScore, hudBest: play.hudBest,
        },
        frame: { ok: fc.ok, bad: fc.bad, badCorners: fc.badCorners, fov: fc.fov, safe: fc.safe },
        canvas: { menu: menuCanvas, play: playCanvas },
        shell: menu.shell, contextMenuBlocked: menu.contextMenuBlocked, gestureBlocked: menu.gestureBlocked,
        issues,
      });
      console.log(`[adapt] matrix ${vp.name} ${issues.length ? `FLAG(${issues.map((i) => i.code).join(', ')})` : 'ok'} load=${loadMs}ms`);
    }
    const matrixFlagged = matrix.filter((m) => m.issues.length);
    check('matrix', '23 视口 × lane-runner（菜单 + 游玩 + 首帧 + 取景 + 触控）', matrixFlagged.length === 0, `flagged=${matrixFlagged.length}/${matrix.length}${matrixFlagged.length ? ' → ' + matrixFlagged.map((m) => `${m.name}[${m.issues.map((i) => i.code).join('|')}]`).join(' ; ') : ''}`);
    }

    // =========================================================================
    // B. 安全区 3 档（内联覆盖 --safe-* + resize 模拟刘海 / 圆角 / 手势条 / 横屏双耳）
    // =========================================================================
    const safeResults = [];
    if (want('safe')) {
    for (const sp of SAFE_PROFILES.filter((v) => !vpSet || vpSet.has(v.name))) {
      const issues = [];
      const exp = { x: sp.left, y: sp.top, w: sp.w - sp.left - sp.right, h: sp.h - sp.top - sp.bottom };
      await resetMedia();
      await setMetrics(sp.w, sp.h, 2);
      await navigate('?probe=1&governor=0&capture=1');
      await waitReady();
      await sleep(260);
      const apply = `(() => { const a = document.getElementById('app'); a.style.setProperty('--safe-top', '${sp.top}px'); a.style.setProperty('--safe-right', '${sp.right}px'); a.style.setProperty('--safe-bottom', '${sp.bottom}px'); a.style.setProperty('--safe-left', '${sp.left}px'); window.dispatchEvent(new Event('resize')); })()`;
      await evaluate(apply);
      await sleep(480);
      const m = await evalJson(SAFE_PROBE);
      await startRun(5);
      await sleep(760);
      const p = await evalJson(SAFE_PROBE);
      const frame = await evalJson('window.__laneRunner.frame()');
      const fc = frameCheck(frame);
      await backToMenu();

      if (Math.abs(m.safe.top - sp.top) > 0.5 || Math.abs(m.safe.right - sp.right) > 0.5 || Math.abs(m.safe.bottom - sp.bottom) > 0.5 || Math.abs(m.safe.left - sp.left) > 0.5) issues.push({ code: 'safe-vars', detail: JSON.stringify(m.safe) });
      if (!nearRect(parseVFrame(m.vframe), exp)) issues.push({ code: 'menu-vframe', detail: `${m.vframe} vs ${JSON.stringify(exp)}` });
      if (m.badCount > 0) issues.push({ code: 'menu-ctrl-in-safe', detail: JSON.stringify(m.badSample.slice(0, 3)) });
      if (!nearRect(p.frameSafe, exp, 1)) issues.push({ code: 'play-frame-safe', detail: `${JSON.stringify(p.frameSafe)} vs ${JSON.stringify(exp)}` });
      if (!(p.frameOk === true && p.vfit === 'ok' && fc.ok)) issues.push({ code: 'play-vframe', detail: `frameOk=${p.frameOk} vfit=${p.vfit} bad=${fc.bad}` });
      if (p.badCount > 0) issues.push({ code: 'play-ctrl-in-safe', detail: JSON.stringify(p.badSample.slice(0, 4)) });
      if (m.badCount === 0 && p.badCount === 0 && p.total < 4) issues.push({ code: 'safe-probe-empty', detail: `menu=${m.total} play=${p.total}` });

      const entry = { name: sp.name, w: sp.w, h: sp.h, insets: { top: sp.top, right: sp.right, bottom: sp.bottom, left: sp.left }, expected: exp, menu: { safe: m.safe, vframe: m.vframe, vfit: m.vfit, total: m.total, badCount: m.badCount, badSample: m.badSample }, play: { safe: p.safe, frameSafe: p.frameSafe, frameOk: p.frameOk, vfit: p.vfit, total: p.total, badCount: p.badCount, badSample: p.badSample, phase: p.phase }, issues };
      safeResults.push(entry);
      check('safe-area', sp.name, issues.length === 0, issues.length ? JSON.stringify(issues) : `menuCtrls=${m.total} playCtrls=${p.total}`);
      await evaluate("(() => { const a = document.getElementById('app'); for (const k of ['--safe-top','--safe-right','--safe-bottom','--safe-left']) a.style.removeProperty(k); window.dispatchEvent(new Event('resize')); })()").catch(() => undefined);
    }
    }

    // =========================================================================
    // C. 3D 五探针
    // =========================================================================
    const probes = {};
    if (want('probes')) {

    // C1 vframe（汇总矩阵 + 安全区）
    const vframeFailed = [...matrix.filter((m) => m.issues.some((i) => i.code === 'vframe')).map((m) => m.name), ...safeResults.filter((r) => r.issues.length).map((r) => r.name)];
    probes.vframe = {
      ok: vframeFailed.length === 0,
      viewports: matrix.length + safeResults.length,
      failed: vframeFailed,
      sample: matrix.slice(0, 6).map((m) => ({ name: m.name, fov: m.frame.fov, safe: m.frame.safe })),
    };
    check('3d', 'probe-1 vframe（8 角投影落在 FrameBox 内，探针独立复算）', probes.vframe.ok, `checked=${probes.vframe.viewports} failed=${vframeFailed.join(',') || '—'}`);

    // C2 quality（三档切换 + DPR 上限 + smooth 可玩）
    {
      const issues = [];
      await resetMedia();
      await setMetrics(390, 844, 2);
      await navigate('?probe=1&governor=0&capture=1');
      await waitReady();
      await sleep(350);
      const snap = () => evalJson(STATE_SNAP);
      const setQ = async (q) => { await evaluate(`window.__laneRunner.setQuality('${q}')`); await sleep(650); return snap(); };
      const ultra = await setQ('ultra');
      const high = await setQ('high');
      const smooth = await setQ('smooth');
      await startRun(21);
      await sleep(1000);
      const smoothPlay = await snap();
      await backToMenu();
      const back = await setQ('ultra');
      const fl = (s) => s.flags || {};
      if (!(ultra.quality === 'ultra' && ultra.datasetQuality === 'ultra' && fl(ultra).ssao === true && fl(ultra).bloom === true && fl(ultra).smaa === true && ultra.dpr <= 2.01 && ultra.dpr >= 1.8)) issues.push({ code: 'ultra', detail: JSON.stringify({ q: ultra.quality, ds: ultra.datasetQuality, flags: ultra.flags, dpr: ultra.dpr }) });
      if (!(high.quality === 'high' && high.datasetQuality === 'high' && fl(high).ssao === false && fl(high).bloom === true && fl(high).smaa === true && high.dpr <= 1.51 && high.dpr >= 1.2)) issues.push({ code: 'high', detail: JSON.stringify({ q: high.quality, ds: high.datasetQuality, flags: high.flags, dpr: high.dpr }) });
      if (!(smooth.quality === 'smooth' && smooth.datasetQuality === 'smooth' && fl(smooth).ssao === false && fl(smooth).bloom === false && fl(smooth).smaa === false && smooth.dpr <= 1.01)) issues.push({ code: 'smooth', detail: JSON.stringify({ q: smooth.quality, ds: smooth.datasetQuality, flags: smooth.flags, dpr: smooth.dpr }) });
      if (!(smoothPlay.phase === 'playing' && smoothPlay.score > 0 && smoothPlay.triangles > 0 && smoothPlay.calls > 0)) issues.push({ code: 'smooth-play', detail: JSON.stringify({ phase: smoothPlay.phase, score: smoothPlay.score, tris: smoothPlay.triangles, calls: smoothPlay.calls }) });
      if (!(back.quality === 'ultra' && fl(back).ssao === true)) issues.push({ code: 'back-ultra', detail: JSON.stringify({ q: back.quality, flags: back.flags }) });
      probes.quality = { ok: issues.length === 0, ultra, high, smooth, smoothPlay, back, issues };
      check('3d', 'probe-2 quality（ultra/high/smooth 三档 + DPR 上限 + smooth 可玩）', issues.length === 0, issues.length ? JSON.stringify(issues) : `dpr=${ultra.dpr}/${high.dpr}/${smooth.dpr} flags=${JSON.stringify(fl(ultra))}/${JSON.stringify(fl(smooth))}`);
    }

    // C3 contextlost（WEBGL_lose_context → 暂停 → 恢复 → 续玩）
    {
      const issues = [];
      await resetMedia();
      await setMetrics(390, 844, 2);
      await navigate('?probe=1&governor=0&capture=1');
      await waitReady();
      await sleep(300);
      await evaluate("window.__laneRunner.setQuality('ultra')");
      await sleep(420);
      await startRun(31);
      await sleep(800);
      const before = await evalJson('window.__laneRunner.getState()');
      const excBefore = exceptions.length;
      const lost = await evalJson("(() => { const c = document.querySelector('#app canvas'); const gl = c.getContext('webgl2') || c.getContext('webgl'); if (!gl) return { ok: false, why: 'no gl' }; window.__glExt = gl.getExtension('WEBGL_lose_context'); if (!window.__glExt) return { ok: false, why: 'no ext' }; window.__glExt.loseContext(); return { ok: true, renderer: gl.getParameter(gl.VERSION) }; })()");
      await sleep(600);
      const during = await evalJson("({ phase: window.__laneRunner.getState().phase, info: window.__laneRunner.renderInfo(), pauseVisible: (() => { const p = document.getElementById('screen-pause'); return !!p && !!p.offsetWidth && getComputedStyle(p).visibility !== 'hidden'; })() })");
      await evaluate('window.__glExt && window.__glExt.restoreContext()');
      await sleep(1100);
      const restored = await evalJson("({ phase: window.__laneRunner.getState().phase, info: window.__laneRunner.renderInfo(), stats: window.__laneRunner.stageStats() })");
      await evaluate('window.__laneRunner.resume()').catch(() => undefined);
      await sleep(1000);
      const after = await evalJson('window.__laneRunner.getState()');
      const excDelta = exceptions.length - excBefore;
      await backToMenu();
      if (!lost.ok) issues.push({ code: 'ext', detail: JSON.stringify(lost) });
      if (during.info?.contextLost !== true) issues.push({ code: 'lost-flag', detail: JSON.stringify(during.info) });
      if (during.phase !== 'paused') issues.push({ code: 'auto-pause', detail: `phase=${during.phase}` });
      if (!during.pauseVisible) issues.push({ code: 'pause-ui', detail: 'pause screen not visible' });
      if (restored.info?.contextLost !== false) issues.push({ code: 'restore-flag', detail: JSON.stringify(restored.info) });
      if (!(restored.stats && restored.stats.triangles > 1000)) issues.push({ code: 'restore-render', detail: JSON.stringify({ tris: restored.stats?.triangles, ctxLost: restored.stats?.contextLost }) });
      if (!(after.phase === 'playing' && after.score > (before.score ?? 0))) issues.push({ code: 'resume-play', detail: `phase=${after.phase} score=${before.score}->${after.score}` });
      if (excDelta > 0) issues.push({ code: 'exceptions', detail: `${excDelta}` });
      probes.contextlost = { ok: issues.length === 0, lost, during, restored, afterPhase: after.phase, score: { before: before.score, after: after.score }, excDelta, issues };
      check('3d', 'probe-3 contextlost（丢上下文 → 自动暂停 → 恢复 → 续玩得分）', issues.length === 0, issues.length ? JSON.stringify(issues) : `score ${before.score}→${after.score}, tris=${restored.stats?.triangles}`);
    }

    // C4 dispose（进出 20 次，GPU 资源计数不增长）
    {
      const issues = [];
      await resetMedia();
      await setMetrics(390, 844, 2);
      await navigate('?probe=1&governor=0&capture=1');
      await waitReady();
      await sleep(300);
      await evaluate("window.__laneRunner.setQuality('ultra')");
      await sleep(420);
      // 预热：几何体在「首次被渲染」时才上传 GPU（renderer.info.memory 只统计已上传的）。
      // 三个主题的环境 GLB 各有一组独立几何体，且默认 startTheme=-1 每局随机：若随机连续抽到同一主题，
      // 「连续两轮计数持平」会把中间平台误判为稳定（实测抽到 theme1 时 64 持平，Snow 主题 13 个几何体直到正式循环才上传）。
      // 因此预热显式轮换 startTheme=0/1/2，保证三个主题都至少显示过一次，再取基线。
      const warmups = [];
      let prevG = -1;
      let stable = 0;
      for (let i = 0; i < 12 && stable < 2; i++) {
        const theme = i % 3;
        await evaluate(`window.__laneRunner.start('endless', { skipCountdown: true, seed: ${41 + i}, startTheme: ${theme} })`);
        await waitFor("window.__laneRunner.getState().phase === 'playing'", 5000, 'phase=playing');
        await sleep(950);
        await backToMenu();
        await sleep(260);
        const info = await evalJson('window.__laneRunner.renderInfo()');
        warmups.push(info?.geometries ?? -1);
        if (info && info.geometries === prevG) stable += 1; else stable = 0;
        prevG = info?.geometries ?? -1;
      }
      await sleep(300);
      const base = await evalJson('window.__laneRunner.renderInfo()');
      const baseGeo = await evalJson('window.__laneRunner.sceneGeo()');
      const newGeos = [];
      let loop1GeoN = -1;
      const excBefore = exceptions.length;
      const samples = [];
      const t0 = Date.now();
      for (let i = 0; i < 20; i++) {
        await evaluate(`window.__laneRunner.start('endless', { skipCountdown: true, seed: ${100 + i} })`);
        await sleep(160);
        await evaluate('window.__laneRunner.toMenu()');
        await sleep(110);
        const smp = await evalJson('window.__laneRunner.renderInfo()');
        samples.push({ i: i + 1, g: smp?.geometries ?? -1, t: smp?.textures ?? -1, p: smp?.programs ?? -1 });
        if (i === 0) {
          const g1 = await evalJson('window.__laneRunner.sceneGeo()');
          loop1GeoN = Array.isArray(g1) ? g1.length : -1;
          const seen = new Set(baseGeo.map((x) => x.uuid));
          for (const g of g1) if (!seen.has(g.uuid)) { newGeos.push(`${g.name} (${g.type})`); if (newGeos.length >= 16) break; }
        }
      }
      await sleep(400);
      const loopMs = Date.now() - t0;
      const end = await evalJson("({ info: window.__laneRunner.renderInfo(), stats: window.__laneRunner.stageStats() })");
      await startRun(77);
      await sleep(750);
      const replay = await evalJson('window.__laneRunner.getState()');
      await backToMenu();
      const excDelta = exceptions.length - excBefore;
      const dg = end.info.geometries - base.geometries;
      const dt = end.info.textures - base.textures;
      const dp = end.info.programs - base.programs;
      if (!base || !end.info) issues.push({ code: 'info', detail: 'renderInfo null' });
      else {
        if (dg > 2) issues.push({ code: 'geometries-growth', detail: `${base.geometries}->${end.info.geometries}` });
        if (dt > 2) issues.push({ code: 'textures-growth', detail: `${base.textures}->${end.info.textures}` });
        if (dp > 1) issues.push({ code: 'programs-growth', detail: `${base.programs}->${end.info.programs}` });
      }
      if (!(replay.phase === 'playing' && replay.score > 0)) issues.push({ code: 'replay', detail: `phase=${replay.phase} score=${replay.score}` });
      if (excDelta > 0) issues.push({ code: 'exceptions', detail: `${excDelta}` });
      probes.dispose = { ok: issues.length === 0, loops: 20, loopMs, warmups, base, samples, baseGeoN: baseGeo.length, loop1GeoN, newGeos, end: end.info, menuTriangles: end.stats?.triangles, replayPhase: replay.phase, replayScore: replay.score, excDelta, issues };
      check('3d', 'probe-4 dispose（进出 20 次，geometries/textures/programs 计数不涨）', issues.length === 0, issues.length ? JSON.stringify(issues) : `geo ${base.geometries}→${end.info.geometries}, tex ${base.textures}→${end.info.textures}, prog ${base.programs}→${end.info.programs}, loop=${loopMs}ms`);
    }

    // C5 first-frame + splash（新文档注入观察脚本）
    {
      const issues = [];
      const BOOT_SCRIPT = `document.addEventListener('DOMContentLoaded', () => { const b = document.getElementById('boot'); const q = (sel) => (b ? b.querySelector(sel) : null); window.__bootObs = b ? { hasBoot: true, brand: (q('.boot-brand')?.textContent || '').trim(), sub: (q('.boot-sub')?.textContent || '').trim(), icon: !!q('.boot-icon'), bar: !!q('.boot-bar'), styled: ['fixed', 'absolute'].includes(getComputedStyle(b).position), atMs: Math.round(performance.now()) } : { hasBoot: false }; });`;
      const { identifier } = await s('Page.addScriptToEvaluateOnNewDocument', { source: BOOT_SCRIPT });
      await resetMedia();
      await setMetrics(390, 844, 2);
      const t0 = Date.now();
      await navigate('?probe=1&governor=0&capture=1');
      await waitReady();
      const loadMs = Date.now() - t0;
      await sleep(250);
      const early = await evalJson("({ obs: window.__bootObs ?? null, ready: document.getElementById('app')?.dataset.ready, version: document.getElementById('app')?.dataset.version, bootStill: !document.getElementById('boot') ? false : !(document.getElementById('boot').classList.contains('is-done')) })");
      await sleep(800);
      const late = await evalJson("({ bootGone: (() => { const b = document.getElementById('boot'); return !b || b.classList.contains('is-done') || getComputedStyle(b).display === 'none'; })(), canvas: null })");
      const firstFrame = await evalJson(CANVAS_PROBE);
      const stats = await evalJson('window.__laneRunner.stageStats()');
      await s('Page.removeScriptToEvaluateOnNewDocument', { identifier }).catch(() => undefined);
      const obs = early.obs;
      if (!(obs && obs.hasBoot && obs.brand.length > 0 && obs.icon && obs.bar && obs.styled)) issues.push({ code: 'splash-dom', detail: JSON.stringify(obs) });
      if (!late.bootGone) issues.push({ code: 'splash-not-removed', detail: 'boot still visible after ready' });
      if (early.ready !== '1') issues.push({ code: 'data-ready', detail: String(early.ready) });
      if (early.version !== EXPECTED_VERSION) issues.push({ code: 'data-version', detail: String(early.version) });
      if (loadMs > 3000) issues.push({ code: 'load-time', detail: `${loadMs}ms` });
      if (!(firstFrame.ok && firstFrame.sd >= 4 && firstFrame.buckets >= 8 && firstFrame.nonBlack >= 0.05)) issues.push({ code: 'first-frame-blank', detail: JSON.stringify(firstFrame) });
      probes['first-frame'] = { ok: issues.length === 0, loadMs, bootObs: obs, bootGone: late.bootGone, firstFrame, stats: stats ? { quality: stats.quality, dpr: stats.dpr, calls: stats.calls, triangles: stats.triangles, points: stats.points, programs: stats.programs, textures: stats.textures } : null, issues };
      check('3d', 'probe-5 first-frame（启动屏首绘即现 + 首帧非纯黑/单色 + 首屏 ≤3s）', issues.length === 0, issues.length ? JSON.stringify(issues) : `bootAt=${obs?.atMs}ms load=${loadMs}ms sd=${firstFrame.sd} buckets=${firstFrame.buckets}`);
    }

    // 探针结束后恢复默认画质（避免把 ultra 写进后续 app-feel 步骤）
    await evaluate("window.__laneRunner.setQuality('auto')").catch(() => undefined);
    await sleep(200);
    }

    // =========================================================================
    // D. app-feel 14 项
    // =========================================================================
    const appFeel = [];
    const af = (id, name, ok, detail = '') => {
      appFeel.push({ id, name, ok: !!ok, detail: String(detail) });
      check('app-feel', `${id} ${name}`, ok, detail);
    };
    if (want('appfeel')) {

    // 1) manifest
    {
      const manifest = JSON.parse(readFileSync(path.join(distDir, 'manifest.webmanifest'), 'utf8'));
      const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
      const has = (size, purpose) => icons.some((i) => i.sizes === size && String(i.purpose ?? 'any').split(' ').includes(purpose) && i.type === 'image/png');
      const sc = Array.isArray(manifest.shortcuts) ? manifest.shortcuts : [];
      const issues = [];
      for (const k of ['id', 'name', 'short_name', 'start_url', 'scope']) if (!manifest[k]) issues.push(`missing ${k}`);
      if (manifest.display !== 'standalone') issues.push(`display=${manifest.display}`);
      if (!Array.isArray(manifest.display_override) || manifest.display_override[0] !== 'fullscreen' || !manifest.display_override.includes('standalone')) issues.push('display_override');
      if (!['portrait', 'landscape', 'any'].includes(manifest.orientation)) issues.push(`orientation=${manifest.orientation}`);
      if (!/^#[0-9a-fA-F]{6}$/.test(manifest.theme_color ?? '') || !/^#[0-9a-fA-F]{6}$/.test(manifest.background_color ?? '')) issues.push('colors');
      if (manifest.lang !== 'zh-CN') issues.push(`lang=${manifest.lang}`);
      if (!has('192x192', 'any')) issues.push('icon 192');
      if (!has('512x512', 'any')) issues.push('icon 512');
      if (!has('512x512', 'maskable')) issues.push('icon maskable');
      if (!has('180x180', 'any')) issues.push('icon 180 apple-touch');
      if (sc.length < 2 || !sc.some((x) => /start=endless/.test(x.url ?? '')) || !sc.some((x) => /start=daily/.test(x.url ?? ''))) issues.push(`shortcuts=${sc.length}`);
      // 图标文件真实存在
      for (const i of icons) { const f = path.join(distDir, String(i.src).replace(/^\.\//, '')); if (!existsSync(f)) issues.push(`icon file missing ${i.src}`); }
      // index.html link 关系
      const html = readFileSync(path.join(distDir, 'index.html'), 'utf8');
      if (!/rel="manifest"/.test(html)) issues.push('no link[rel=manifest]');
      if (!/rel="apple-touch-icon"/.test(html)) issues.push('no link[rel=apple-touch-icon]');
      if (!/name="apple-mobile-web-app-capable" content="yes"/.test(html)) issues.push('no apple-mobile-web-app-capable');
      // 快捷方式直达：?start=daily 打开后应直接进入 starting/playing
      await resetMedia();
      await setMetrics(390, 844, 2);
      await navigate('?probe=1&start=daily');
      await waitReady();
      await sleep(250);
      const scState = await evalJson('window.__laneRunner.getState()');
      if (!['starting', 'playing'].includes(scState.phase) || scState.mode !== 'daily') issues.push(`shortcut start → phase=${scState.phase} mode=${scState.mode}`);
      await backToMenu();
      af('01-manifest', 'manifest 字段齐全 + 快捷方式可直达', issues.length === 0, issues.length ? JSON.stringify(issues) : `icons=${icons.length} shortcuts=${sc.length} 192/512/maskable/180 齐`);
    }

    // 2) standalone（display-mode: standalone 仿真；CDP 原生 display-mode 仿真在无头 Edge 不生效，用「文档脚本注入 matchMedia shim」走同一检测链路）
    {
      const issues = [];
      const SHIM = `(() => { const orig = window.matchMedia.bind(window); window.matchMedia = (q) => { if (/display-mode\\s*:\\s*standalone/.test(String(q))) { return { matches: true, media: String(q), onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return false; } }; } return orig(q); }; })();`;
      await s('Emulation.setEmulatedMedia', { features: [{ name: 'display-mode', value: 'standalone' }] }).catch(() => undefined);
      const { identifier } = await s('Page.addScriptToEvaluateOnNewDocument', { source: SHIM });
      await setMetrics(390, 844, 2);
      await navigate('?probe=1');
      await waitReady();
      await sleep(260);
      const st = await evalJson('window.__laneRunner.getState()');
      const ds = await evaluate("document.getElementById('app').dataset.standalone");
      if (st.standalone !== true) issues.push(`state.standalone=${st.standalone}`);
      if (ds !== '1') issues.push(`dataset.standalone=${ds}`);
      await s('Page.removeScriptToEvaluateOnNewDocument', { identifier }).catch(() => undefined);
      await resetMedia();
      await navigate('?probe=1');
      await waitReady();
      await sleep(200);
      const st2 = await evalJson('window.__laneRunner.getState()');
      const ds2 = await evaluate("document.getElementById('app').dataset.standalone");
      if (st2.standalone !== false || ds2 !== '0') issues.push(`browser tab standalone=${st2.standalone}/${ds2}`);
      af('02-standalone', 'display-mode: standalone 检测（PWA 启动无地址栏）', issues.length === 0, issues.length ? JSON.stringify(issues) : 'standalone=1 in PWA mode (matchMedia shim), 0 in browser tab');
    }

    // 3) fullscreen 按钮（点击接线 + dataset 同步）
    {
      const issues = [];
      await setMetrics(390, 844, 2);
      await navigate('?probe=1&governor=0&capture=1');
      await waitReady();
      await sleep(300);
      const hasBtn = await evaluate("!![...document.querySelectorAll('#screen-menu .lr-chipbtn')].find((b) => b.textContent.trim() === '⛶')");
      if (!hasBtn) issues.push('fullscreen btn missing');
      const exc0 = exceptions.length;
      await evaluate("[...document.querySelectorAll('#screen-menu .lr-chipbtn')].find((b) => b.textContent.trim() === '⛶')?.click()", { userGesture: true });
      await sleep(600);
      const on = await evalJson('window.__laneRunner.getState()');
      const dsOn = await evaluate("document.getElementById('app').dataset.fullscreen ?? null");
      // 退出全屏（再点一次；若未进入则跳过）
      await evaluate("[...document.querySelectorAll('#screen-menu .lr-chipbtn')].find((b) => b.textContent.trim() === '⛶')?.click()", { userGesture: true }).catch(() => undefined);
      await sleep(500);
      const off = await evalJson('window.__laneRunner.getState()');
      const dsOff = await evaluate("document.getElementById('app').dataset.fullscreen ?? null");
      const excDelta = exceptions.length - exc0;
      if (excDelta > 0) issues.push(`exceptions=${excDelta}`);
      if (!!on.fullscreen !== (dsOn === '1')) issues.push(`dataset sync on: state=${on.fullscreen} ds=${dsOn}`);
      if (!!off.fullscreen !== (dsOff === '1')) issues.push(`dataset sync off: state=${off.fullscreen} ds=${dsOff}`);
      if (on.fullscreen === true && off.fullscreen === true) issues.push('toggle off failed');
      af('03-fullscreen', '全屏按钮接线（进入/退出与 dataset 同步）', issues.length === 0, issues.length ? JSON.stringify(issues) : `entered=${on.fullscreen} afterExit=${off.fullscreen}（无头环境 requestFullscreen 行为以实测为准）`);
    }

    // 4) no-scroll（来自矩阵 23 视口）
    {
      const bad = matrix.filter((m) => m.issues.some((i) => i.code.startsWith('no-scroll')));
      af('04-no-scroll', '全屏后不可滚动（23 视口菜单 + 游玩）', bad.length === 0, bad.length ? bad.map((m) => m.name).join(',') : `23/23 scrollW/H ≤ viewport`);
    }

    // 5) no-zoom-no-select（390×844 菜单壳层计算样式 + 事件）
    {
      const m = matrix.find((x) => x.name === 'iphone-15-390x844');
      const s5 = m ? m.shell : null;
      const issues = [];
      if (!s5) issues.push('no sample');
      else {
        if (!s5.viewportMeta) issues.push('viewport meta');
        if (!s5.themeColor) issues.push('theme-color');
        if (!s5.iosMeta) issues.push('ios meta');
        if (!s5.htmlLocked) issues.push('html overflow/overscroll');
        if (!s5.appFixed) issues.push('app position');
        if (!s5.noSelect) issues.push('user-select');
        if (!s5.touchNone) issues.push('stage touch-action');
        if (!s5.touchManip) issues.push('body touch-action');
      }
      if (!m || !m.contextMenuBlocked) issues.push('contextmenu not blocked');
      if (!m || !m.gestureBlocked) issues.push('gesturestart not blocked');
      af('05-no-zoom-no-select', '禁双击缩放 / 长按选中 / 右键菜单 / 双指手势', issues.length === 0, issues.length ? JSON.stringify(issues) : 'viewport-fit=cover + user-scalable=no + user-select:none + touch-action + contextmenu/gesturestart prevented');
    }

    // 6) safe-area（3 档安全区）
    {
      const bad = safeResults.filter((r) => r.issues.length);
      af('06-safe-area', '安全区（刘海/圆角/手势条/横屏双耳）HUD 与控件内缩 + FrameBox 内缩', bad.length === 0, bad.length ? bad.map((r) => `${r.name}[${r.issues.map((i) => i.code).join('|')}]`).join(' ; ') : `3/3 profiles ok`);
    }

    // 7) 返回键 → 暂停（history.back 触发 platform.interceptBack）
    {
      const issues = [];
      await resetMedia();
      await setMetrics(390, 844, 2);
      await navigate('?probe=1&governor=0&capture=1');
      await waitReady();
      await sleep(250);
      await startRun(9);
      await sleep(500);
      const url0 = await evaluate('location.pathname + location.search');
      const hist0 = await evaluate('history.length');
      await evaluate('history.back()');
      await sleep(550);
      const s1 = await evalJson("({ phase: window.__laneRunner.getState().phase, url: location.pathname + location.search, pauseVisible: (() => { const p = document.getElementById('screen-pause'); return !!p && !!p.offsetWidth && getComputedStyle(p).visibility !== 'hidden'; })() })");
      if (s1.phase !== 'paused') issues.push(`back#1 phase=${s1.phase}`);
      if (!s1.pauseVisible) issues.push('pause screen not visible');
      if (s1.url !== url0) issues.push(`navigated away: ${s1.url}`);
      await evaluate('history.back()');
      await sleep(500);
      const s2 = await evalJson("({ phase: window.__laneRunner.getState().phase, url: location.pathname + location.search })");
      if (s2.phase !== 'playing') issues.push(`back#2 phase=${s2.phase} (应恢复游玩)`);
      if (s2.url !== url0) issues.push(`navigated away#2: ${s2.url}`);
      const hist1 = await evaluate('history.length');
      await backToMenu();
      af('07-back-pause', '返回键/返回手势：游玩中 → 暂停，再按 → 继续，不离开页面', issues.length === 0, issues.length ? JSON.stringify(issues) : `history ${hist0}→${hist1}, phase playing→paused→playing`);
    }

    // 8) 切后台自动暂停（visibilitychange 仿真）
    {
      const issues = [];
      await setMetrics(390, 844, 2);
      await navigate('?probe=1&governor=0&capture=1');
      await waitReady();
      await sleep(250);
      await startRun(13);
      await sleep(600);
      await evaluate("(() => { window.__visOrig = { state: Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState'), hidden: Object.getOwnPropertyDescriptor(Document.prototype, 'hidden') }; Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); })()");
      await sleep(420);
      const hidden = await evalJson("({ phase: window.__laneRunner.getState().phase, score: Number(window.__laneRunner.getState().score), pauseVisible: (() => { const p = document.getElementById('screen-pause'); return !!p && !!p.offsetWidth && getComputedStyle(p).visibility !== 'hidden'; })() })");
      await sleep(600);
      const later = await evalJson("({ phase: window.__laneRunner.getState().phase, score: Number(window.__laneRunner.getState().score) })");
      await evaluate("(() => { delete document.visibilityState; delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); })()");
      await sleep(420);
      const back = await evalJson("({ phase: window.__laneRunner.getState().phase, score: Number(window.__laneRunner.getState().score) })");
      await sleep(500);
      const back2 = await evalJson("({ phase: window.__laneRunner.getState().phase, score: Number(window.__laneRunner.getState().score) })");
      if (hidden.phase !== 'paused') issues.push(`hidden phase=${hidden.phase}`);
      if (!hidden.pauseVisible) issues.push('pause UI hidden');
      if (later.score !== hidden.score || later.phase !== 'paused') issues.push(`score moved while hidden: ${hidden.score}->${later.score}`);
      if (back.phase !== 'paused' || back2.phase !== 'paused') issues.push(`auto-resumed on visible: ${back.phase}`);
      if (back2.score !== later.score) issues.push(`score moved while visible-paused: ${later.score}->${back2.score}`);
      await evaluate('window.__laneRunner.resume()').catch(() => undefined);
      await sleep(450);
      const resumed = await evalJson("({ phase: window.__laneRunner.getState().phase, score: Number(window.__laneRunner.getState().score) })");
      if (resumed.phase !== 'playing') issues.push(`resume phase=${resumed.phase}`);
      await backToMenu();
      af('08-visibility-pause', '切后台/切标签自动暂停且时间冻结，回前台不自动续玩', issues.length === 0, issues.length ? JSON.stringify(issues) : `score ${hidden.score} 冻结 ${later.score}→${back2.score}, 手动 resume 后续玩`);
    }

    // 9) Wake Lock & 触觉（预热前注入 stub：platform 构造时读取 navigator.wakeLock / vibrate，晚注入会错过能力探测）
    {
      const issues = [];
      const WL_STUB = `(() => { window.__wl = { req: 0, rel: 0, err: '' }; window.__vib = []; try { Object.defineProperty(Navigator.prototype, 'wakeLock', { configurable: true, get() { return { request: async () => { window.__wl.req += 1; const l = { released: false, release: async () => { if (!l.released) { l.released = true; window.__wl.rel += 1; } }, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; }, onrelease: null }; window.__wl.sentinel = l; return l; } }; } }); } catch (e) { window.__wl.err = String(e); } try { Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: (p) => { window.__vib.push(p); return true; } }); } catch (e) { window.__wl.vibErr = String(e); } })();`;
      await resetMedia();
      const { identifier: wlId } = await s('Page.addScriptToEvaluateOnNewDocument', { source: WL_STUB });
      await setMetrics(390, 844, 2);
      await navigate('?probe=1&governor=0&capture=1');
      await waitReady();
      await sleep(280);
      await startRun(17);
      await sleep(500);
      const wl1 = await evalJson('({ wl: { req: window.__wl.req, rel: window.__wl.rel, err: window.__wl.err, vibErr: window.__wl.vibErr || null }, phase: window.__laneRunner.getState().phase })');
      await evaluate('window.__laneRunner.pause()');
      await sleep(350);
      const wl2 = await evalJson('({ wl: { req: window.__wl.req, rel: window.__wl.rel }, phase: window.__laneRunner.getState().phase })');
      await evaluate('window.__laneRunner.resume()');
      await sleep(450);
      const wl3 = await evalJson('({ wl: { req: window.__wl.req, rel: window.__wl.rel }, phase: window.__laneRunner.getState().phase })');
      await backToMenu();
      await sleep(200);
      // 触觉：真实手势点击模式卡（有用户激活）→ 应调用 vibrate；关闭震动开关后再点 → 不再调用
      const h0 = await evalJson('window.__laneRunner.hapticLog()');
      const vib0 = await evalJson('window.__vib.length');
      await evaluate("document.querySelector('#screen-menu .lr-mode[data-mode=\"endless\"]').click()", { userGesture: true });
      await sleep(450);
      const h1 = await evalJson('window.__laneRunner.hapticLog()');
      const vib1 = await evalJson('window.__vib.length');
      await backToMenu();
      await evaluate('window.__laneRunner.setHaptics(false)');
      await sleep(150);
      await evaluate("document.querySelector('#screen-menu .lr-mode[data-mode=\"endless\"]').click()", { userGesture: true });
      await sleep(350);
      const h2 = await evalJson('window.__laneRunner.hapticLog()');
      const vib2 = await evalJson('window.__vib.length');
      await backToMenu();
      await evaluate('window.__laneRunner.setHaptics(true)');
      await s('Page.removeScriptToEvaluateOnNewDocument', { identifier: wlId }).catch(() => undefined);
      if (!wl1.wl || wl1.wl.err) issues.push(`wakeLock stub: ${wl1.wl?.err ?? 'missing'}`);
      if (!(wl1.wl.req >= 1)) issues.push(`wakeLock not requested on play (req=${wl1.wl?.req})`);
      if (!(wl2.wl.rel >= 1)) issues.push(`wakeLock not released on pause (rel=${wl2.wl?.rel})`);
      if (!(wl3.wl.req > wl1.wl.req)) issues.push(`wakeLock not re-acquired on resume (req=${wl3.wl?.req})`);
      const hapticDelta1 = h1.count - h0.count;
      const vibDelta1 = vib1 - vib0;
      if (!(hapticDelta1 >= 1 && vibDelta1 >= 1)) issues.push(`haptic not fired on gesture start (log+${hapticDelta1}, vibrate+${vibDelta1}, userActivation=${await evaluate('navigator.userActivation?.hasBeenActive ?? null')})`);
      if (h2.count !== h1.count || vib2 !== vib1) issues.push(`haptic fired while disabled (log+${h2.count - h1.count}, vibrate+${vib2 - vib1})`);
      af('09-wakelock-haptics', '游玩时申请屏幕常亮(Wake Lock)、暂停释放；震动随设置开关', issues.length === 0, issues.length ? JSON.stringify(issues) : `wakeLock req=${wl3.wl.req} rel=${wl2.wl.rel}; haptic log ${h0.count}→${h1.count}（关震动后保持 ${h2.count}）`);
    }

    // 10) 离线 PWA（真实注册 SW → CDP 离线 → reload；更强的关服务器测试见 smoke:lane-runner:pwa）
    {
      const issues = [];
      await resetMedia();
      await setMetrics(390, 844, 2);
      await navigate('');
      await waitReady(30000);
      await waitFor("document.getElementById('app')?.dataset.sw === '1'", 12000, 'sw registered').catch(() => undefined);
      await waitFor('!!navigator.serviceWorker.controller', 10000, 'sw controller').catch(() => undefined);
      const sw1 = await evalJson("({ sw: document.getElementById('app')?.dataset.sw ?? null, manifestOk: document.getElementById('app')?.dataset.manifestOk ?? null, controller: !!navigator.serviceWorker.controller })");
      if (sw1.sw !== '1') issues.push('sw not registered');
      if (sw1.manifestOk !== '1') issues.push(`manifestOk=${sw1.manifestOk}`);
      if (!sw1.controller) issues.push('no controller');
      await s('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
      await sleep(250);
      const excBefore = exceptions.length;
      const t0 = Date.now();
      await s('Page.reload', { ignoreCache: false });
      let offOk = true;
      try { await waitReady(20000); } catch { offOk = false; }
      const offlineMs = Date.now() - t0;
      await s('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
      const off = offOk ? await evalJson("(() => { const s = window.__laneRunner.getState(); const st = window.__laneRunner.stageStats(); return { phase: s.phase, tris: st ? st.triangles : 0, controller: !!navigator.serviceWorker.controller, onLine: navigator.onLine }; })()") : null;
      if (!offOk) issues.push('offline reload failed');
      else {
        if (off.phase !== 'menu') issues.push(`offline phase=${off.phase}`);
        if (!(off.tris > 1000)) issues.push(`offline tris=${off.tris}`);
        if (!off.controller) issues.push('controller lost offline');
      }
      if (exceptions.length - excBefore > 0) issues.push(`exceptions=${exceptions.length - excBefore}`);
      af('10-offline-pwa', 'SW 预缓存 + 断网 reload 仍可启动 3D 场景（更强：关服务器实测见 smoke:lane-runner:pwa）', issues.length === 0, issues.length ? JSON.stringify(issues) : `offlineReload=${offlineMs}ms tris=${off?.tris} controller=${off?.controller}`);
    }

    // 11) 触控目标 ≥48px（矩阵菜单/游玩 + 设置抽屉 5 个视口）
    {
      const issues = [];
      for (const m of matrix) {
        if (m.issues.some((i) => ['menu-small-ctrl', 'touch-buttons', 'hud-pause-small'].includes(i.code))) issues.push(`${m.name}:${m.issues.filter((i) => ['menu-small-ctrl', 'touch-buttons', 'hud-pause-small'].includes(i.code)).map((i) => i.code).join('|')}`);
      }
      const sheetResults = [];
      for (const vp of SHEET_VIEWPORTS) {
        await resetMedia();
        await setMetrics(vp.w, vp.h, 2);
        await navigate('?probe=1&governor=0&capture=1');
        await waitReady();
        await sleep(240);
        await evaluate("window.__laneRunner.openSheet('settings')");
        await sleep(520);
        const sh = await evalJson(SHEET_PROBE);
        const scroll = await evalJson("({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, vw: innerWidth, vh: innerHeight })");
        await evaluate('window.__laneRunner.closeSheet(false)').catch(() => undefined);
        await sleep(160);
        const bad = [];
        if (!sh.ok) bad.push(sh.reason ?? 'sheet');
        else {
          if (sh.small.length) bad.push(`small=${JSON.stringify(sh.small.slice(0, 4))}`);
          if (sh.outside.length) bad.push(`outside=${JSON.stringify(sh.outside.slice(0, 4))}`);
          if (scroll.sw > vp.w + 1 || scroll.sh > vp.h + 1) bad.push(`doc-scroll=${scroll.sw}x${scroll.sh}`);
        }
        sheetResults.push({ vp: vp.name, ok: bad.length === 0, count: sh.count ?? 0, small: sh.small ?? [], outside: sh.outside ?? [], issues: bad });
        if (bad.length) issues.push(`${vp.name}: ${bad.join(' ')}`);
      }
      af('11-touch-targets', '可点击控件 ≥48px 且在视口内（菜单 / 游玩触控键 / HUD 暂停 / 设置抽屉）', issues.length === 0, issues.length ? JSON.stringify(issues) : `23 视口菜单 + 游玩，5 视口设置抽屉（${sheetResults.map((r) => r.count).join('/')} 控件）`);
    }

    // 12) 启动屏 & 加载（来自 probe-5）
    {
      const p = probes['first-frame'];
      const ok = !!p && p.bootObs?.hasBoot && p.bootGone && p.loadMs <= 3000 && p.issues.every((i) => i.code !== 'splash-dom' && i.code !== 'splash-not-removed' && i.code !== 'load-time' && i.code !== 'data-ready');
      af('12-splash-load', '启动屏（品牌 + 图标 + 进度条）首绘即现、就绪后移除、首屏 ≤3.0s', ok, p ? `bootAt=${p.bootObs?.atMs}ms load=${p.loadMs}ms bootGone=${p.bootGone}` : 'no probe data');
    }

    // 13) prefers-reduced-motion
    {
      const issues = [];
      await s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await setMetrics(390, 844, 2);
      await navigate('?probe=1&governor=0&capture=1');
      await waitReady();
      await sleep(300);
      const rm = await evalJson("({ app: window.__laneRunner.isReducedMotion(), mq: matchMedia('(prefers-reduced-motion: reduce)').matches })");
      if (rm.app !== true || rm.mq !== true) issues.push(JSON.stringify(rm));
      await startRun(23);
      await sleep(900);
      const st = await evalJson('window.__laneRunner.getState()');
      if (!(st.phase === 'playing' && Number(st.score) > 0)) issues.push(`play phase=${st.phase} score=${st.score}`);
      await backToMenu();
      await resetMedia();
      af('13-reduced-motion', 'prefers-reduced-motion: reduce 生效且仍可正常游玩', issues.length === 0, issues.length ? JSON.stringify(issues) : `reducedMotion=true, score=${st.score}`);
    }

    // 14) 全屏一局 e2e（全屏 → 模式卡 → 倒计时跳过 → 暂停/继续 → 结算 → 再来一局 → 菜单）
    {
      const issues = [];
      const steps = [];
      await resetMedia();
      await setMetrics(390, 844, 2);
      await navigate('?probe=1&governor=0&capture=1');
      await waitReady();
      await sleep(320);
      const exc0 = exceptions.length;
      const err0 = consoleErrors.length;
      const phase = () => evaluate("window.__laneRunner.getState().phase").catch(() => 'err');
      const clickSel = async (sel) => { const ok = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.click(); return true; })()`, { userGesture: true }); await sleep(420); return ok; };

      // (a) 全屏
      const clickedFs = await evaluate("(() => { const b = [...document.querySelectorAll('#screen-menu .lr-chipbtn')].find((x) => x.textContent.trim() === '⛶'); if (!b) return false; b.click(); return true; })()", { userGesture: true });
      await sleep(520);
      const fsState = await evalJson('window.__laneRunner.getState()');
      const fsVis = await evalJson("(() => { const el = document.fullscreenElement; const r = el ? el.getBoundingClientRect() : null; return { el: el ? el.id || el.tagName : null, w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0, vw: innerWidth, vh: innerHeight }; })()");
      steps.push({ step: 'fullscreen', clicked: clickedFs, fullscreen: fsState.fullscreen, element: fsVis });

      // (b) 真实点击模式卡 → starting → 跳过倒计时 → playing
      const clickedMode = await clickSel('#screen-menu .lr-mode[data-mode="endless"]');
      const p1 = await phase();
      steps.push({ step: 'mode-card', clicked: clickedMode, phase: p1 });
      if (!['starting', 'playing'].includes(p1)) issues.push(`mode click → phase=${p1}`);
      if (p1 === 'starting') {
        await evaluate('window.__laneRunner.skipCountdown()');
        await sleep(420);
      }
      const p2 = await phase();
      if (p2 !== 'playing') issues.push(`after skipCountdown phase=${p2}`);
      await sleep(650);
      const scoreBefore = Number(await evaluate('window.__laneRunner.getState().score'));

      // (c) 点 HUD 暂停按钮 → paused（面板可见）→ 点继续 → playing
      const pauseEl = await evalJson("(() => { const b = document.querySelector('.lr-hud2__pause'); if (!b) return null; const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), disabled: !!b.disabled }; })()");
      const clickedPause = await clickSel('.lr-hud2__pause');
      const p3 = await phase();
      const pauseVisible = await evaluate("(() => { const p = document.getElementById('screen-pause'); return !!p && !!p.offsetWidth && getComputedStyle(p).visibility !== 'hidden'; })()");
      steps.push({ step: 'pause', btn: pauseEl, clicked: clickedPause, phase: p3, pauseVisible });
      if (p3 !== 'paused') issues.push(`pause click → phase=${p3}`);
      if (!pauseVisible) issues.push('pause panel not visible');
      const clickedResume = await evaluate("(() => { const p = document.getElementById('screen-pause'); const b = p && (p.querySelector('.lr-btn--primary') || [...p.querySelectorAll('.lr-btn')].find((x) => /继续|resume/i.test(x.textContent || ''))); if (!b) return false; b.click(); return true; })()", { userGesture: true });
      await sleep(480);
      const p4 = await phase();
      steps.push({ step: 'resume', clicked: clickedResume, phase: p4 });
      if (p4 !== 'playing') issues.push(`resume click → phase=${p4}`);

      // (d) 结算 → result 面板 → 再来一局
      await evaluate('window.__laneRunner.forceFinish()');
      let p5 = await phase();
      if (p5 !== 'result') { await waitFor("window.__laneRunner.getState().phase === 'result'", 6000, 'phase=result').catch(() => undefined); p5 = await phase(); }
      const resultVisible = await evaluate("(() => { const r = document.getElementById('screen-result'); return !!r && !!r.offsetWidth && getComputedStyle(r).visibility !== 'hidden' && getComputedStyle(r).opacity !== '0'; })()");
      steps.push({ step: 'result', phase: p5, resultVisible });
      if (p5 !== 'result') issues.push(`forceFinish → phase=${p5}`);
      if (!resultVisible) issues.push('result panel not visible');
      const clickedAgain = await evaluate("(() => { const r = document.getElementById('screen-result'); const b = r && (r.querySelector('.lr-btn--primary') || [...r.querySelectorAll('.lr-btn')].find((x) => /再来|again|重/i.test(x.textContent || ''))); if (!b) return false; b.click(); return true; })()", { userGesture: true });
      await sleep(500);
      let p6 = await phase();
      if (p6 === 'starting') { await evaluate('window.__laneRunner.skipCountdown()'); await sleep(420); p6 = await phase(); }
      steps.push({ step: 'again', clicked: clickedAgain, phase: p6 });
      if (!['starting', 'playing'].includes(p6)) issues.push(`play-again click → phase=${p6}`);
      if (p6 === 'playing') { await sleep(500); const sc2 = Number(await evaluate('window.__laneRunner.getState().score')); if (!(sc2 > 0)) issues.push(`second run score=${sc2}`); }
      await backToMenu();
      const p7 = await phase();
      steps.push({ step: 'to-menu', phase: p7 });
      if (p7 !== 'menu') issues.push(`toMenu → phase=${p7}`);

      // 退出全屏，恢复
      await evaluate("(() => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); })()").catch(() => undefined);
      await sleep(350);
      const newExceptions = exceptions.slice(exc0);
      const newConsole = consoleErrors.slice(err0).filter((e) => !ALLOWED_CONSOLE_STRICT(e.text));
      if (newExceptions.length) issues.push(`exceptions: ${JSON.stringify(newExceptions.slice(0, 2))}`);
      if (newConsole.length) issues.push(`console errors: ${JSON.stringify(newConsole.slice(0, 2))}`);
      af('14-fullscreen-run-e2e', '全屏一局 e2e：全屏 → 模式卡 → 游玩 → 暂停/继续 → 结算 → 再来一局 → 主菜单', issues.length === 0, issues.length ? JSON.stringify(issues) : `fullscreen=${fsState.fullscreen} score=${scoreBefore} steps=${steps.map((x) => x.step).join('→')}`);
      appFeel[appFeel.length - 1].steps = steps;
    }

    // =========================================================================
    // 汇总
    // =========================================================================
    }
    const failedChecks = checks.filter((c) => !c.ok);
    const allowedConsole = consoleErrors.filter((e) => ALLOWED_CONSOLE_STRICT(e.text));
    const realConsole = consoleErrors.filter((e) => !ALLOWED_CONSOLE_STRICT(e.text));
    check('runtime', '零未捕获异常 / 零控制台错误', exceptions.length === 0 && realConsole.length === 0, `exceptions=${exceptions.length} consoleErrors=${realConsole.length} allowed=${allowedConsole.length}${exceptions.length ? ' → ' + JSON.stringify(exceptions.slice(0, 2)) : ''}${realConsole.length ? ' → ' + JSON.stringify(realConsole.slice(0, 2)) : ''}`);

    const durationMs = Date.now() - tStart;
    const report = {
      suite: 'lane-runner-adapt',
      version: '0.12.0',
      date: stamp,
      generatedAt: new Date().toISOString(),
      durationMs,
      browser: version.product,
      navigations: navCount,
      summary: {
        checks: checks.length,
        passed: checks.filter((c) => c.ok).length,
        failed: checks.filter((c) => !c.ok).length,
        flagged: failedChecks.map((c) => `${c.group}:${c.id}`),
        viewports: matrix.length,
        viewportsOk: matrix.length - matrixFlagged.length,
        safeProfiles: safeResults.length,
        safeProfilesOk: safeResults.filter((r) => !r.issues.length).length,
        probes: 5,
        probesOk: ['vframe', 'quality', 'contextlost', 'dispose', 'first-frame'].filter((k) => probes[k]?.ok).length,
        appFeel: appFeel.length,
        appFeelOk: appFeel.filter((a) => a.ok).length,
        exceptions: exceptions.length,
        consoleErrors: realConsole.length,
      },
      checks,
      viewports: matrix,
      safeAreas: safeResults,
      probes,
      appFeel,
      errors: { exceptions, consoleErrors: realConsole, consoleErrorsAllowed: allowedConsole.map((e) => e.text) },
    };

    mkdirSync(probesDir, { recursive: true });
    const partial = !!(onlySet || vpSet);
    const outFile = path.join(probesDir, `${stamp}-lane-runner-adapt${partial ? '.partial' : ''}.json`);
    writeFileSync(outFile, JSON.stringify(report, null, 2));

    console.log(`\n[adapt] ${report.summary.passed}/${report.summary.checks} checks passed | viewports ${report.summary.viewportsOk}/${report.summary.viewports} | safe ${report.summary.safeProfilesOk}/${report.summary.safeProfiles} | 3d probes ${report.summary.probesOk}/5 | app-feel ${report.summary.appFeelOk}/14 | ${durationMs}ms`);
    console.log(`[adapt] report → ${outFile}`);
    if (failedChecks.length) {
      console.log(`[adapt] FLAGGED: ${failedChecks.map((c) => `${c.group}:${c.id}`).join(' ; ')}`);
      process.exitCode = 1;
    }
  } catch (error) {
    state.fatal = state.fatal ?? error;
    console.error(`[adapt] FATAL: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
    process.exitCode = 2;
  } finally {
    clearTimeout(hardTimer);
    conn?.close();
    await new Promise((resolve) => { server.closeAllConnections?.(); server.close(() => resolve(undefined)); });
    try { edge.proc.kill(); } catch { /* ignore */ }
    if (!exited) {
      exited = true;
      await sleep(250);
      try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
    }
  }
}

main().catch((error) => { console.error(error); process.exitCode = 2; });