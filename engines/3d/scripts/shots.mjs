#!/usr/bin/env node
// 0.4.0 截图矩阵（scripts/shots.mjs）
// 依据 docs/02-旗舰质量契约.md §1.4：产出 docs/shots/<slug>/ 四张旗舰截图 + 指标记录
//   390x844-ultra.png · 844x390-ultra.png · 1440x900-ultra.png · 390x844-high.png
// 自动部分：首帧非纯黑 / 非纯单色（对落盘 PNG 本体解码统计）、console error 0、未捕获异常 0、
//   data-ready="1"、data-quality 生效、data-vfit="ok"、calls / triangles 在对应画质预算内、首屏 ≤3.0s。
// 走查 12 项（人工 / AI 视觉评审）不在此脚本内，结论见 docs/shots/<slug>/WALKTHROUGH.md。
// 零新增依赖（Node 22 全局 WebSocket 直连 CDP；PNG 解码用 node:zlib）。
// 用法：node scripts/shots.mjs [slug] [--no-build] [--seed=11] [--ms=1500] [--out=<dir>]

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

const argv = process.argv.slice(2);
const flags = argv.filter((a) => a.startsWith('--'));
const positional = argv.filter((a) => !a.startsWith('--'));
const slug = positional[0] ?? 'lane-runner';
const appDir = path.join(root, 'apps', slug);
const distDir = path.join(appDir, 'dist');
const outDir = flags.find((a) => a.startsWith('--out='))?.slice(6) ?? path.join(root, 'docs', 'shots', slug);
const noBuild = flags.includes('--no-build');
const seed = Number(flags.find((a) => a.startsWith('--seed='))?.slice(7) ?? 11);
const holdMs = Number(flags.find((a) => a.startsWith('--ms='))?.slice(5) ?? 1500);

if (!existsSync(path.join(appDir, 'package.json'))) {
  console.error(`[shots] 未找到模板 app：apps/${slug}`);
  process.exit(2);
}
const pkg = JSON.parse(readFileSync(path.join(appDir, 'package.json'), 'utf8'));

// 截图矩阵（与 docs/02 §1.4 一一对应）；startTheme 显式指定，避免每次开局随机主题导致不可复现
// 主题：0 = 霓虹城 · 1 = 赤岩峡谷 · 2 = 极光雪原；三张 ultra 覆盖三主题，high 与同视口 ultra 同主题（city）便于 A/B 对比
const THEME_NAMES = ['city', 'canyon', 'snow'];
const SHOTS = [
  { name: '390x844-ultra', w: 390, h: 844, dpr: 2, quality: 'ultra', mobile: true, theme: 0 },
  { name: '844x390-ultra', w: 844, h: 390, dpr: 2, quality: 'ultra', mobile: true, theme: 1 },
  { name: '1440x900-ultra', w: 1440, h: 900, dpr: 1, quality: 'ultra', mobile: false, theme: 2 },
  { name: '390x844-high', w: 390, h: 844, dpr: 2, quality: 'high', mobile: true, theme: 0 },
];

// 画质预算（docs/02 §3.1）
const BUDGET = {
  ultra: { calls: 140, triangles: 320000 },
  high: { calls: 90, triangles: 220000 },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// 无头 Edge / 静态服务 / CDP（与 adapt-smoke.mjs 同构，自包含）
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
    '--window-size=1440,900', '--lang=zh-CN', 'about:blank',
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
// PNG 解码（8-bit RGB / RGBA，非隔行）→ 统计画面是否非纯黑 / 非单色
// ---------------------------------------------------------------------------
function decodePng(buf) {
  const SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < 8; i++) if (buf[i] !== SIG[i]) throw new Error('not a PNG');
  let off = 8;
  let width = 0; let height = 0; let bitDepth = 0; let colorType = 0; let interlace = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      bitDepth = data[8]; colorType = data[9]; interlace = data[12];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (bitDepth !== 8 || interlace !== 0 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`unsupported PNG format: bitDepth=${bitDepth} colorType=${colorType} interlace=${interlace}`);
  }
  const channels = colorType === 6 ? 4 : 3;
  const stride = width * channels;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const pixels = Buffer.alloc(stride * height);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
    const cur = pixels.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? cur[x - channels] : 0;
      const b = prev[x];
      const c = x >= channels ? prev[x - channels] : 0;
      let v = line[x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      cur[x] = v & 0xff;
    }
    prev = cur;
  }
  return { width, height, channels, pixels };
}

function analyzePng(buf) {
  const img = decodePng(buf);
  const { width, height, channels, pixels } = img;
  const total = width * height;
  const step = Math.max(1, Math.floor(Math.sqrt(total / 24000)));
  let n = 0; let sum = 0; let sum2 = 0; let nonBlack = 0; let blown = 0; let satSum = 0;
  const buckets = new Set();
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * channels;
      const r = pixels[i]; const g = pixels[i + 1]; const b = pixels[i + 2];
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const mx = Math.max(r, g, b); const mn = Math.min(r, g, b);
      sum += lum; sum2 += lum * lum;
      if (lum > 10) nonBlack += 1;
      if (lum > 246) blown += 1;
      satSum += mx === 0 ? 0 : (mx - mn) / mx;
      buckets.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
      n += 1;
    }
  }
  const mean = sum / n;
  const sd = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
  const r2 = (v, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
  return {
    width, height, sampled: n, meanLum: r2(mean), sdLum: r2(sd), buckets12bit: buckets.size,
    nonBlackRatio: r2(nonBlack / n, 3), blownRatio: r2(blown / n, 4), meanSaturation: r2(satSum / n, 3),
  };
}

function dirBytes(dir) {
  let total = 0; let files = 0;
  const walk = (d) => {
    for (const ent of readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, ent.name);
      if (ent.isDirectory()) walk(p);
      else { total += statSync(p).size; files += 1; }
    }
  };
  walk(dir);
  return { bytes: total, files };
}

// ---------------------------------------------------------------------------
// 主流程
// ---------------------------------------------------------------------------
async function main() {
  const tStart = Date.now();
  if (!noBuild) {
    const { build } = await import('vite');
    const t0 = Date.now();
    await build({ root: appDir, configFile: path.join(appDir, 'vite.config.ts'), logLevel: 'warn' });
    console.log(`[shots] vite build ${Date.now() - t0}ms`);
  }
  if (!existsSync(path.join(distDir, 'index.html'))) throw new Error(`缺少 apps/${slug}/dist，请先构建`);
  mkdirSync(outDir, { recursive: true });

  const edgePath = findEdge();
  const { server, url } = await startStaticServer(distDir);
  const profileDir = mkdtempSync(path.join(os.tmpdir(), `g3d-shots-${slug}-`));
  const edge = launchEdge(edgePath, profileDir);
  let conn = null;
  const exceptions = [];
  const consoleErrors = [];
  const shots = [];

  try {
    const wsUrl = await edge.wsUrlPromise;
    conn = new CdpConnection(wsUrl);
    await conn.open();
    const browserVersion = (await conn.send('Browser.getVersion')).product ?? 'unknown';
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

    const evaluate = async (expression, { awaitPromise = false, timeoutMs = 60000 } = {}) => {
      const result = await s('Runtime.evaluate', { expression, awaitPromise, returnByValue: true }, timeoutMs);
      if (result.exceptionDetails) {
        throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text ?? 'evaluate exception');
      }
      return result.result?.value;
    };
    const evalJson = async (expr) => {
      const raw = await evaluate(`JSON.stringify(${expr})`);
      return raw === undefined ? null : JSON.parse(raw);
    };
    const waitFor = async (predicate, timeoutMs, label = '') => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        const ok = await evaluate(`(()=>{try{return !!(${predicate});}catch(e){return false;}})()`).catch(() => false);
        if (ok) return true;
        await sleep(100);
      }
      throw new Error(`waitFor 超时（${label || predicate}，${timeoutMs}ms）`);
    };

    let gpu = null;
    for (const shot of SHOTS) {
      const issues = [];
      const excBefore = exceptions.length;
      const errBefore = consoleErrors.length;
      const target = SHOTS.indexOf(shot) + 1;

      // 每张用干净上下文：新 profile 不方便（Edge 只启动一次），改为清 localStorage 后导航
      await s('Emulation.setTouchEmulationEnabled', { enabled: shot.mobile, maxTouchPoints: shot.mobile ? 5 : 1 });
      await s('Emulation.setDeviceMetricsOverride', {
        width: shot.w, height: shot.h, deviceScaleFactor: shot.dpr, mobile: shot.mobile,
        screenWidth: shot.w, screenHeight: shot.h,
        screenOrientation: { type: shot.w > shot.h ? 'landscapePrimary' : 'portraitPrimary', angle: shot.w > shot.h ? 90 : 0 },
      });
      const tNav = Date.now();
      await s('Page.navigate', { url: `${url}?probe=1&governor=0&capture=1` });
      await sleep(80);
      await waitFor("window.__laneRunner && window.__laneRunner.ready === true && document.getElementById('app')?.dataset.ready === '1'", 30000, 'app ready');
      const loadMs = Date.now() - tNav;
      // 精确首屏：performance.now() 在 data-ready 时刻（导航起点为 timeOrigin）
      const readyPerf = await evaluate('Math.round(performance.now())');
      await sleep(260);
      if (target === 1) {
        gpu = await evalJson("(() => { const c = document.createElement('canvas'); const gl = c.getContext('webgl2'); if (!gl) return null; const ext = gl.getExtension('WEBGL_debug_renderer_info'); return { version: gl.getParameter(gl.VERSION), vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR), renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) }; })()");
      }

      // 指定画质（与设置面板同一路径）并等其生效
      await evaluate(`window.__laneRunner.setQuality('${shot.quality}')`);
      await waitFor(`document.getElementById('app')?.dataset.quality === '${shot.quality}' && window.__laneRunner.stageStats()?.quality === '${shot.quality}'`, 6000, `quality=${shot.quality}`);
      await sleep(420);

      // 进一局（endless，跳到游玩），等速度起来后取景
      await evaluate(`window.__laneRunner.start('endless', { skipCountdown: true, seed: ${seed}, startTheme: ${shot.theme} })`);
      await waitFor("window.__laneRunner.getState().phase === 'playing'", 5000, 'phase=playing');
      await sleep(holdMs);
      // 等两帧渲染完再截图
      await evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))', { awaitPromise: true });
      const pngResult = await s('Page.captureScreenshot', { format: 'png', fromSurface: true }, 60000);
      const pngBuf = Buffer.from(pngResult.data, 'base64');
      const file = path.join(outDir, `${shot.name}.png`);
      writeFileSync(file, pngBuf);

      const snap = await evalJson(`(() => {
        const app = document.getElementById('app');
        const st = window.__laneRunner.getState();
        const stats = window.__laneRunner.stageStats();
        const info = window.__laneRunner.renderInfo();
        const fr = window.__laneRunner.frame();
        return {
          phase: st.phase, score: Number(st.score), dist: Number(st.dist), theme: st.theme, combo: st.combo, coins: st.coins, speed: Math.round(Number(st.speed) * 100) / 100, fps: st.fps,
          dataset: { ready: app.dataset.ready ?? null, quality: app.dataset.quality ?? null, vfit: app.dataset.vfit ?? null, vframe: app.dataset.vframe ?? null, version: app.dataset.version ?? null },
          stats, info, frameOk: fr ? fr.ok : null, frameOutside: fr ? fr.outside : null,
          breakdown: window.__laneRunner.renderBreakdown ? window.__laneRunner.renderBreakdown() : null,
          canvas: (() => { const c = document.querySelector('#app canvas'); return c ? { w: c.width, h: c.height, cssW: Math.round(c.getBoundingClientRect().width), cssH: Math.round(c.getBoundingClientRect().height) } : null; })(),
          scroll: { w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight },
        };
      })()`);

      const image = analyzePng(pngBuf);
      const budget = BUDGET[shot.quality];
      const flags = snap.stats?.postfxState?.flags ?? {};

      // -------- 自动判定 --------
      const expectW = Math.round(shot.w * shot.dpr);
      const expectH = Math.round(shot.h * shot.dpr);
      if (image.width !== expectW || image.height !== expectH) issues.push({ code: 'png-size', detail: `${image.width}x${image.height} != ${expectW}x${expectH}` });
      if (!(image.meanLum > 8 && image.meanLum < 235)) issues.push({ code: 'luminance', detail: `mean=${image.meanLum}` });
      if (!(image.sdLum >= 12)) issues.push({ code: 'monochrome-sd', detail: `sd=${image.sdLum}` });
      if (!(image.buckets12bit >= 24)) issues.push({ code: 'color-buckets', detail: `buckets=${image.buckets12bit}` });
      if (!(image.nonBlackRatio >= 0.35)) issues.push({ code: 'non-black', detail: `ratio=${image.nonBlackRatio}` });
      if (snap.dataset.ready !== '1') issues.push({ code: 'data-ready', detail: String(snap.dataset.ready) });
      if (snap.dataset.quality !== shot.quality) issues.push({ code: 'data-quality', detail: String(snap.dataset.quality) });
      if (snap.dataset.vfit !== 'ok') issues.push({ code: 'data-vfit', detail: String(snap.dataset.vfit) });
      if (snap.phase !== 'playing' || !(snap.score > 0)) issues.push({ code: 'gameplay', detail: `phase=${snap.phase} score=${snap.score}` });
      if (snap.theme !== shot.theme) issues.push({ code: 'theme', detail: `${snap.theme} != ${shot.theme}` });
      if (snap.stats?.contextLost) issues.push({ code: 'context-lost', detail: 'renderer context lost' });
      if (!snap.stats || !(snap.stats.calls > 0) || !(snap.stats.triangles > 0)) issues.push({ code: 'renderer-info', detail: JSON.stringify(snap.stats) });
      if (snap.stats && snap.stats.calls > budget.calls) issues.push({ code: 'budget-calls', detail: `${snap.stats.calls} > ${budget.calls}` });
      if (snap.stats && snap.stats.triangles > budget.triangles) issues.push({ code: 'budget-triangles', detail: `${snap.stats.triangles} > ${budget.triangles}` });
      if (!(readyPerf <= 3000)) issues.push({ code: 'first-screen-ms', detail: `${readyPerf}ms > 3000ms` });
      if (exceptions.length !== excBefore) issues.push({ code: 'exceptions', detail: JSON.stringify(exceptions.slice(excBefore)) });
      if (consoleErrors.length !== errBefore) issues.push({ code: 'console-errors', detail: JSON.stringify(consoleErrors.slice(errBefore)) });
      if (shot.quality === 'ultra' && !(flags.ssao === true && flags.bloom === true && flags.smaa === true)) issues.push({ code: 'postfx-flags', detail: JSON.stringify(flags) });
      if (shot.quality === 'high' && !(flags.ssao === false && flags.bloom === true && flags.smaa === true)) issues.push({ code: 'postfx-flags', detail: JSON.stringify(flags) });

      const shotReport = {
        name: shot.name, file: path.relative(root, file).replaceAll('\\', '/'), css: { w: shot.w, h: shot.h }, dpr: shot.dpr, quality: shot.quality, mobile: shot.mobile,
        pngBytes: pngBuf.byteLength, firstScreenMs: readyPerf, loadWallMs: loadMs,
        gameplay: { seed, holdMs, startTheme: shot.theme, theme: snap.theme, phase: snap.phase, score: snap.score, dist: snap.dist, combo: snap.combo, coins: snap.coins, speed: snap.speed, fps: snap.fps },
        canvas: snap.canvas, scroll: snap.scroll,
        dataset: snap.dataset, frameOk: snap.frameOk, frameOutside: snap.frameOutside, breakdown: snap.breakdown,
        renderer: snap.stats ? {
          calls: snap.stats.calls, triangles: snap.stats.triangles, points: snap.stats.points, geometries: snap.stats.geometries,
          textures: snap.stats.textures, programs: snap.stats.programs, dpr: snap.stats.dpr, frameMs: snap.stats.frameMs,
          postfx: snap.stats.postfx, postfxFlags: flags,
        } : null,
        renderInfo: snap.info, image, budget, issues, ok: issues.length === 0,
      };
      shots.push(shotReport);
      console.log(`[shots] ${issues.length === 0 ? 'PASS' : 'FAIL'} ${shot.name} — ${image.width}x${image.height} ${Math.round(pngBuf.byteLength / 1024)}KB · firstScreen=${readyPerf}ms · calls=${snap.stats?.calls} tris=${snap.stats?.triangles} geo=${snap.stats?.geometries} tex=${snap.stats?.textures} · lum=${image.meanLum} sd=${image.sdLum} buckets=${image.buckets12bit}${issues.length ? ' · ' + JSON.stringify(issues) : ''}`);
    }

    // 可选：--sweep 同视口同主题下 ultra / high / smooth 三档亮度与饱和度对照（画质档观感一致性）
    let qualitySweep = null;
    if (flags.includes('--sweep')) {
      qualitySweep = [];
      await s('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await s('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true, screenWidth: 390, screenHeight: 844, screenOrientation: { type: 'portraitPrimary', angle: 0 } });
      await s('Page.navigate', { url: `${url}?probe=1&governor=0&capture=1` });
      await sleep(80);
      await waitFor("window.__laneRunner && window.__laneRunner.ready === true && document.getElementById('app')?.dataset.ready === '1'", 30000, 'sweep ready');
      await sleep(250);
      for (const q of ['ultra', 'high', 'smooth']) {
        await evaluate(`window.__laneRunner.toMenu()`).catch(() => undefined);
        await sleep(150);
        await evaluate(`window.__laneRunner.setQuality('${q}')`);
        await waitFor(`document.getElementById('app')?.dataset.quality === '${q}' && window.__laneRunner.stageStats()?.quality === '${q}'`, 6000, `sweep ${q}`);
        await sleep(320);
        await evaluate(`window.__laneRunner.start('endless', { skipCountdown: true, seed: ${seed}, startTheme: ${SHOTS[0].theme} })`);
        await waitFor("window.__laneRunner.getState().phase === 'playing'", 5000, 'sweep playing');
        await sleep(holdMs);
        await evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))', { awaitPromise: true });
        const smp = await evalJson(`(() => {
          const c = document.querySelector('#app canvas'); const S = 96;
          const t = document.createElement('canvas'); t.width = S; t.height = S;
          const ctx = t.getContext('2d', { willReadFrequently: true }); ctx.drawImage(c, 0, 0, S, S);
          const d = ctx.getImageData(0, 0, S, S).data; let sum = 0, sum2 = 0, sat = 0, blown = 0;
          for (let i = 0; i < S * S; i++) { const r = d[i*4], g = d[i*4+1], b = d[i*4+2]; const l = 0.2126*r + 0.7152*g + 0.0722*b; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); sum += l; sum2 += l*l; sat += mx ? (mx - mn) / mx : 0; if (l > 246) blown++; }
          const n = S * S; const mean = sum / n;
          const st = window.__laneRunner.stageStats();
          return { meanLum: Math.round(mean * 10) / 10, sdLum: Math.round(Math.sqrt(Math.max(0, sum2 / n - mean * mean)) * 10) / 10, saturation: Math.round((sat / n) * 1000) / 1000, blownRatio: Math.round((blown / n) * 1000) / 1000, calls: st.calls, triangles: st.triangles, frameMs: st.frameMs };
        })()`);
        qualitySweep.push({ quality: q, ...smp });
      }
      await evaluate('window.__laneRunner.toMenu()').catch(() => undefined);
      console.log(`[shots] sweep ${qualitySweep.map((x) => `${x.quality}: lum=${x.meanLum} sat=${x.saturation} calls=${x.calls}`).join(' | ')}`);
    }

    // 资产体积（台账合计 + dist 合计）
    const manifestPath = path.join(appDir, 'assets.manifest.json');
    let assets = null;
    if (existsSync(manifestPath)) {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
      const entries = manifest.entries ?? manifest.assets ?? [];
      const totalBytes = entries.reduce((acc, e) => acc + Number(e.bytes ?? e.size ?? 0), 0);
      assets = { manifestEntries: entries.length, manifestBytes: totalBytes, manifestVersion: manifest.gameVersion ?? manifest.version ?? null, dist: dirBytes(distDir) };
    } else {
      assets = { dist: dirBytes(distDir) };
    }

    const failed = shots.filter((x) => !x.ok).map((x) => x.name);
    const report = {
      generatedAt: new Date().toISOString(), slug, version: pkg.version, command: `npm run shots -- ${slug}`,
      environment: { browser: browserVersion, gpu, note: '无头 Edge + ANGLE/D3D11，非真机；走查 12 项为 AI 视觉评审（非真人）' },
      game: { seed, holdMs, mode: 'endless', start: 'skipCountdown', themes: THEME_NAMES },
      assets,
      shots,
      qualitySweep,
      summary: { shots: shots.length, passed: shots.length - failed.length, failed: failed.length, flagged: failed },
    };
    const metricsFile = path.join(outDir, 'metrics.json');
    writeFileSync(metricsFile, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`[shots] ${report.summary.passed}/${report.summary.shots} passed | firstScreen=${shots.map((x) => `${x.name}:${x.firstScreenMs}ms`).join(' ')}`);
    console.log(`[shots] metrics → ${metricsFile}`);
    if (failed.length) process.exitCode = 1;
  } finally {
    conn?.close();
    try { edge.proc.kill(); } catch { /* ignore */ }
    server.close();
    await sleep(250);
    try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

main().catch((error) => {
  console.error('[shots] FATAL', error?.stack ?? error);
  process.exit(2);
});