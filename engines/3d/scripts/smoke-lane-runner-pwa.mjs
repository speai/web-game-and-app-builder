#!/usr/bin/env node
// 0.3.0 无头 Edge PWA 实测（scripts/smoke-lane-runner-pwa.mjs）
// 与 smoke-lane-runner.mjs 不同，这里**不**带 ?probe=1 / ?nosw=1，走真实用户路径：
//   1) 127.0.0.1 静态服务 apps/lane-runner/dist → 打开首页（390×844@2 移动仿真）
//   2) 等待 Service Worker 注册成功（#app dataset.sw=1）并接管页面（controller 非空）
//   3) 检查 Cache Storage：lane-runner-v0.3.0 缓存条目数 ≥ 51（7 CORE + 44 资产），关键文件在缓存内
//   4) CDP 断网（Network.emulateNetworkConditions offline）→ reload：页面仍从 SW 缓存启动、ready=1、
//      3D 场景三角面 > 8000、可开局游玩得分 > 0、零失败资源；截图 docs/probes/<date>-lane-runner-pwa-offline.png
//   5) 恢复联网 → 报告 docs/probes/<date>-lane-runner-pwa.json
// 用法：node scripts/smoke-lane-runner-pwa.mjs [--no-build] [--timeout-ms=120000]

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const appDir = path.join(root, 'apps', 'lane-runner');
const distDir = path.join(appDir, 'dist');
const probesDir = path.join(root, 'docs', 'probes');

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 120000;

function localDateStamp() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
const stamp = localDateStamp();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

async function main() {
  if (!noBuild) {
    const { build } = await import('vite');
    const t0 = Date.now();
    await build({ root: appDir, configFile: path.join(appDir, 'vite.config.ts'), logLevel: 'warn' });
    console.log(`[pwa-smoke] vite build ${Date.now() - t0}ms`);
  }
  if (!existsSync(path.join(distDir, 'index.html'))) throw new Error('缺少 apps/lane-runner/dist，请先构建');

  const swAssets = JSON.parse(readFileSync(path.join(distDir, 'sw-assets.json'), 'utf8'));
  const swSource = readFileSync(path.join(distDir, 'sw.js'), 'utf8');
  const swVersion = /const VERSION = '([^']+)'/.exec(swSource)?.[1] ?? '';
  const coreList = [...(/const CORE = \[([^\]]+)\]/.exec(swSource)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const normalize = (p) => p.replace(/^\.\//, '').replace(/^\//, '');
  const distHtml = readFileSync(path.join(distDir, 'index.html'), 'utf8');
  const htmlAssetRefs = [...distHtml.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map((m) => normalize(m[1]));
  const expectedCacheSet = new Set([...coreList.map(normalize), ...swAssets.map(normalize), ...htmlAssetRefs]);
  const expectedCacheEntries = expectedCacheSet.size; // CORE 与 sw-assets 有重叠（4 个图标），按并集计
  const expectedCacheInfo = { total: expectedCacheEntries, core: coreList.length, swAssets: swAssets.length, buildAssets: htmlAssetRefs };

  const edgePath = findEdge();
  const { server, url } = await startStaticServer(distDir);
  const profileDir = mkdtempSync(path.join(os.tmpdir(), 'g3d-lane-pwa-'));
  const edge = launchEdge(edgePath, profileDir);
  let conn = null;

  const failedRequests = [];
  const exceptions = [];
  const checks = [];
  const notes = { expectedCacheEntries: expectedCacheInfo };
  let fatal = null;

  const check = (name, ok, detail = '') => {
    checks.push({ name, ok: !!ok, detail: String(detail) });
    console.log(`[pwa-smoke] ${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  };

  const hardTimer = setTimeout(() => { fatal = new Error(`pwa smoke 超时（${hardTimeoutMs}ms）`); conn?.close(); }, hardTimeoutMs);

  try {
    const wsUrl = await edge.wsUrlPromise;
    conn = new CdpConnection(wsUrl);
    await conn.open();
    const version = await conn.send('Browser.getVersion');
    notes.browser = version.product;

    const { targetId } = await conn.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await conn.send('Target.attachToTarget', { targetId, flatten: true });
    const s = (method, params, timeoutMs) => conn.send(method, params, sessionId, timeoutMs);

    conn.onEvent((message) => {
      if (message.sessionId !== sessionId || !message.method) return;
      if (message.method === 'Network.loadingFailed') {
        const p = message.params ?? {};
        failedRequests.push({ id: p.requestId, error: p.errorText, type: p.type, canceled: !!p.canceled });
      } else if (message.method === 'Runtime.exceptionThrown') {
        const d = message.params?.exceptionDetails;
        exceptions.push(d?.exception?.description ?? d?.text ?? 'exception');
      }
    });

    await s('Page.enable');
    await s('Runtime.enable');
    await s('Network.enable');
    await s('Emulation.setDeviceMetricsOverride', {
      width: 390, height: 844, deviceScaleFactor: 2, mobile: true, screenWidth: 390, screenHeight: 844,
      screenOrientation: { type: 'portraitPrimary', angle: 0 },
    });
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
      return raw === undefined ? null : JSON.parse(raw);
    };
    const waitFor = async (predicate, timeoutMs, label = '') => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        if (fatal) throw fatal;
        const ok = await evaluate(`(()=>{try{return !!(${predicate});}catch(e){return false;}})()`).catch(() => false);
        if (ok) return true;
        await sleep(120);
      }
      throw new Error(`waitFor 超时（${label || predicate}，${timeoutMs}ms）`);
    };

    // ---- 1) 首次访问：真实 SW 注册 ----
    const navT0 = Date.now();
    await s('Page.navigate', { url });
    await waitFor("window.__laneRunner && window.__laneRunner.ready === true", 20000, 'app ready (online)');
    notes.firstLoadMs = Date.now() - navT0;
    await waitFor("document.getElementById('app')?.dataset.sw === '1'", 12000, 'sw registered');
    await waitFor("document.getElementById('app')?.dataset.manifestOk === '1' || document.getElementById('app')?.dataset.manifestOk === '0'", 8000, 'manifest check').catch(() => undefined);
    const swState = await evalJsonAsync(`(async()=>{
      const reg = await navigator.serviceWorker.ready;
      const keys = await caches.keys();
      const cache = await caches.open(${JSON.stringify(swVersion)});
      const reqs = await cache.keys();
      const urls = reqs.map((r) => new URL(r.url).pathname);
      const has = (p) => urls.some((u) => u.endsWith(p));
      return {
        active: !!reg.active, scope: reg.scope, controlling: !!navigator.serviceWorker.controller,
        cacheKeys: keys, cacheCount: reqs.length, expected: ${expectedCacheEntries},
        hasIndex: has('/index.html'), hasSwAssets: has('/sw-assets.json'), hasSw: has('/sw.js'),
        hasEntryJs: urls.some((u) => ((f) => f.startsWith('index-') && f.endsWith('.js'))(u.split('/').pop())),
        hasThreeJs: urls.some((u) => ((f) => f.startsWith('three-') && f.endsWith('.js'))(u.split('/').pop())),
        hasCss: urls.some((u) => ((f) => f.startsWith('style-') && f.endsWith('.css'))(u.split('/').pop())),
        hasGlb: has('/assets/models/char-runner.glb'), hasBgm: has('/assets/audio/bgm-neon-drive.mp3'),
        hasIcon: has('/icons/icon-512.png'),
        manifestOk: document.getElementById('app')?.dataset.manifestOk,
      };
    })()`);
    notes.sw = swState;
    check('SW 注册成功并激活（dataset.sw=1）', (await evaluate("document.getElementById('app')?.dataset.sw")) === '1', JSON.stringify({ active: swState.active, scope: swState.scope }));
    check(`SW 预缓存完整：Cache Storage[${swVersion}] 条目 ≥ ${expectedCacheEntries}（7 CORE + ${swAssets.length} 资产）`, swState.cacheCount >= expectedCacheEntries, `entries=${swState.cacheCount}`);
    check('缓存命中关键文件（index.html / sw-assets.json / 入口 JS / three / CSS / GLB / BGM / 图标）', swState.hasIndex && swState.hasSwAssets && swState.hasEntryJs && swState.hasThreeJs && swState.hasCss && swState.hasGlb && swState.hasBgm && swState.hasIcon, JSON.stringify({ i: swState.hasIndex, a: swState.hasSwAssets, js: swState.hasEntryJs, three: swState.hasThreeJs, css: swState.hasCss, g: swState.hasGlb, m: swState.hasBgm, ic: swState.hasIcon }));

    // 让 SW 接管当前页面（clients.claim 已声明，等待 controller 生效）
    await waitFor('!!navigator.serviceWorker.controller', 8000, 'sw controller').catch(() => undefined);
    const controlling = await evaluate('!!navigator.serviceWorker.controller');
    check('SW 已接管页面（navigator.serviceWorker.controller 非空）', controlling === true, `manifestOk=${swState.manifestOk}`);
    check('首次在线加载 manifest 自检通过', swState.manifestOk === '1', `manifestOk=${swState.manifestOk}`);

    // ---- 2) 断网 → reload：应完全由 SW 缓存启动 ----
    // 强度更高：直接关掉本地静态服务器（真·没有网络源），再 reload —— 能起来就证明完全由 Cache Storage 供给
    failedRequests.length = 0;
    exceptions.length = 0;
    await new Promise((resolve) => { server.closeAllConnections?.(); server.close(() => resolve(undefined)); });
    notes.serverClosedBeforeOffline = true;
    await s('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await sleep(250);
    // 注意：SW 已接管时缓存的资源断网仍可取到，所以用「缓存里没有的路径」+ navigator.onLine 验证断网生效
    const offlineProbe = await evalJsonAsync(`(async()=>{
      const onLine = navigator.onLine;
      let uncached = 'served';
      try { const r = await fetch('./__offline_probe_' + Date.now() + '.txt'); uncached = r.status; } catch { uncached = 'rejected'; }
      return { onLine, uncached };
    })()`);
    check('断网模拟生效（navigator.onLine=false，未缓存请求无法返回 200）', offlineProbe.onLine === false && offlineProbe.uncached !== 'served', JSON.stringify(offlineProbe));

    const offT0 = Date.now();
    await s('Page.reload', { ignoreCache: false });
    let offlineReady = true;
    try {
      await waitFor("window.__laneRunner && window.__laneRunner.ready === true && window.__laneRunner.getState().phase === 'menu'", 20000, 'app ready (offline reload)');
    } catch (e) {
      offlineReady = false;
      notes.offlineReloadError = String(e?.message ?? e);
    }
    notes.offlineReloadMs = Date.now() - offT0;
    check('断网 reload：页面从 SW 缓存启动并进入主菜单', offlineReady, `offlineReloadMs=${notes.offlineReloadMs}${notes.offlineReloadError ? ` err=${notes.offlineReloadError}` : ''}`);

    let offlinePlay = null;
    if (offlineReady) {
      // 离线等待场景就绪（模型/贴图/音频全走缓存）
      await sleep(1800);
      const pre = await evalJson(`({ready: window.__laneRunner.ready, phase: window.__laneRunner.getState().phase, errs: window.__laneRunner.errors.slice(), sw: document.getElementById('app')?.dataset.sw, i18nLeak: /menu\\.[a-z]|hud\\.[a-z]|pause\\./i.test(document.body.innerText)})`);
      const stats0 = await evalJson('window.__laneRunner.stageStats()');
      await evaluate("window.__laneRunner.start('endless', { skipCountdown: true, seed: 7 })", { userGesture: true });
      await sleep(2600);
      const st = await evalJson('window.__laneRunner.getState()');
      const stats = await evalJson('window.__laneRunner.stageStats()');
      offlinePlay = { pre, start: stats0 ? { quality: stats0.quality, triangles: stats0.triangles, calls: stats0.calls } : null, st: { phase: st.phase, score: st.score, dist: st.dist }, stats: stats ? { quality: stats.quality, triangles: stats.triangles, calls: stats.calls, textures: stats.textures } : null };
      notes.offlinePlay = offlinePlay;

      const res = await s('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false }, 60000);
      const png = Buffer.from(res.data, 'base64');
      const shotFile = path.join(probesDir, `${stamp}-lane-runner-pwa-offline.png`);
      mkdirSync(probesDir, { recursive: true });
      writeFileSync(shotFile, png);
      notes.offlineScreenshot = { file: path.relative(root, shotFile).replaceAll('\\', '/'), bytes: png.byteLength };

      check('断网：3D 场景就绪（主菜单三角面 > 8000、无页面错误）', !!stats0 && stats0.triangles > 8000 && pre.errs.length === 0 && pre.i18nLeak === false, `tris=${stats0?.triangles} calls=${stats0?.calls} quality=${stats0?.quality} errs=${pre.errs.length} leak=${pre.i18nLeak}`);
      check('断网：可开局游玩并得分（phase=playing、score>0）', st.phase === 'playing' && st.score > 0, `phase=${st.phase} score=${st.score} dist=${st.dist} tris=${stats?.triangles}`);
    }

    // ---- 3) 恢复联网 ----
    await s('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    await sleep(300);

    const netFailures = failedRequests.filter((f) => !/offline|internet_disconnected/i.test(f.error ?? ''));
    check('断网期间无异常资源失败（除离线预期的网络拒绝）', netFailures.filter((f) => f.type !== 'Fetch' && f.type !== 'Document').length === 0, `networkFailures=${failedRequests.length} nonExpected=${netFailures.filter((f) => f.type !== 'Fetch' && f.type !== 'Document').length}`);
    check('全程无未捕获异常', exceptions.length === 0, exceptions.slice(0, 2).join(' | '));

    const ok = checks.every((c) => c.ok);
    const report = {
      ok,
      suite: 'lane-runner-pwa',
      generatedAt: new Date().toISOString(),
      url,
      swVersion,
      swAssetsCount: swAssets.length,
      checks,
      notes,
      failedRequests: failedRequests.slice(0, 20),
      exceptions: exceptions.slice(0, 5),
    };
    mkdirSync(probesDir, { recursive: true });
    const reportFile = path.join(probesDir, `${stamp}-lane-runner-pwa.json`);
    writeFileSync(reportFile, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`[pwa-smoke] report: ${path.relative(root, reportFile).replaceAll('\\', '/')} | ${checks.filter((c) => c.ok).length}/${checks.length} checks | ok=${ok}`);
    if (!ok) process.exitCode = 1;
  } catch (error) {
    fatal = fatal ?? error;
    console.error(`[pwa-smoke] FATAL ${error?.stack ?? error}`);
    process.exitCode = 1;
  } finally {
    clearTimeout(hardTimer);
    conn?.close();
    try { edge.proc.kill(); } catch { /* ignore */ }
    server.close();
    await sleep(400);
    try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

await main();