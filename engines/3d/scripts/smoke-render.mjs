// 0.2.0 无头 Edge 冒烟（scripts/smoke-render.mjs）
// 流程：Vite 打包 tools/smoke/render → 复制 fixtures/render → 本地 http 服务 → 启动无头 Edge（GPU/ANGLE）→ 零依赖 CDP
//   → 手机视口 390×844 @2x 打开页面 → 等 window.__SMOKE_REPORT__.screenshotReady → 截图 → 调 __SMOKE_FINISH__ 做 dispose 断言
//   → 写 docs/probes/<date>-render-smoke.png / .json → 校验全部 check 与零 console error → 退出码 0/1。
// 用法：node scripts/smoke-render.mjs [--no-screenshot] [--keep-dist] [--timeout-ms=180000]

import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const smokeRoot = path.join(root, 'tools', 'smoke', 'render');
const outDir = path.join(root, '.smoke-dist', 'render');
const probesDir = path.join(root, 'docs', 'probes');

const args = new Set(process.argv.slice(2));
const noScreenshot = args.has('--no-screenshot');
const keepDist = args.has('--keep-dist');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const pageTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 180000;

function localDateStamp() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
const stamp = localDateStamp();

function findEdge() {
  const candidates = [
    process.env.EDGE_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedgewebview2.exe',
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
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
    case '.wasm': return 'application/wasm';
    case '.svg': return 'image/svg+xml';
    default: return 'application/octet-stream';
  }
}

function startStaticServer(dir) {
  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (url.pathname === '/favicon.ico') {
        res.writeHead(204);
        res.end();
        return;
      }
      let rel = decodeURIComponent(url.pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.resolve(dir, `.${rel}`);
      if (file !== dir && !file.startsWith(dir + path.sep)) {
        res.writeHead(403);
        res.end('forbidden');
        return;
      }
      if (!existsSync(file) || !statSync(file).isFile()) {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        res.end(`not found: ${url.pathname}`);
        return;
      }
      const data = readFileSync(file);
      res.writeHead(200, {
        'content-type': mimeFor(file),
        'cache-control': 'no-store',
        'content-length': data.byteLength,
      });
      res.end(data);
    } catch (error) {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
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
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.handlers = [];
    this.ws = null;
  }

  open() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      const timer = setTimeout(() => reject(new Error('CDP WebSocket open timeout')), 15000);
      ws.addEventListener('open', () => {
        clearTimeout(timer);
        resolve();
      });
      ws.addEventListener('error', (event) => {
        clearTimeout(timer);
        reject(new Error(`CDP WebSocket error: ${event.message ?? 'unknown'}`));
      });
      ws.addEventListener('message', (event) => {
        let message;
        try {
          message = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data));
        } catch {
          return;
        }
        if (typeof message.id === 'number') {
          const pending = this.pending.get(message.id);
          if (!pending) return;
          this.pending.delete(message.id);
          clearTimeout(pending.timer);
          if (message.error) pending.reject(new Error(`${pending.method}: ${message.error.message ?? JSON.stringify(message.error)}`));
          else pending.resolve(message.result ?? {});
        } else {
          for (const handler of this.handlers) handler(message);
        }
      });
    });
  }

  onEvent(handler) {
    this.handlers.push(handler);
  }

  send(method, params = {}, sessionId, timeoutMs = 30000) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer, method });
      this.ws.send(JSON.stringify(payload));
    });
  }

  close() {
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
  }
}

function launchEdge(edgePath, profileDir) {
  const edgeArgs = [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--disable-translate',
    '--hide-scrollbars',
    '--mute-audio',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--use-angle=d3d11',
    '--window-size=430,932',
    '--lang=zh-CN',
    'about:blank',
  ];
  const proc = spawn(edgePath, edgeArgs, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  let stderrBuf = '';
  const wsUrlPromise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Edge 未在 25s 内报告 DevTools 地址。stderr: ${stderrBuf.slice(-800)}`)), 25000);
    proc.stderr.setEncoding('utf8');
    proc.stderr.on('data', (chunk) => {
      stderrBuf = (stderrBuf + chunk).slice(-16000);
      const match = stderrBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    proc.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    proc.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Edge 提前退出 code=${code}。stderr: ${stderrBuf.slice(-800)}`));
    });
  });
  return { proc, wsUrlPromise, getStderr: () => stderrBuf };
}

async function main() {
  const edgePath = findEdge();
  console.log(`[smoke] edge: ${edgePath}`);

  // 1) Vite 打包冒烟页
  const { build } = await import('vite');
  const buildStart = Date.now();
  await build({
    root: smokeRoot,
    configFile: false,
    base: './',
    publicDir: path.join(smokeRoot, 'public'),
    logLevel: 'warn',
    build: {
      outDir,
      emptyOutDir: true,
      target: 'es2022',
      sourcemap: false,
      assetsInlineLimit: 0,
      cssCodeSplit: false,
      chunkSizeWarningLimit: 2048,
    },
  });
  // 2) 复制 fixtures
  cpSync(path.join(root, 'fixtures', 'render'), path.join(outDir, 'fixtures'), {
    recursive: true,
    filter: (src) => !src.endsWith('README.md'),
  });
  const builtFiles = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else builtFiles.push(`${path.relative(outDir, full)} (${statSync(full).size}B)`);
    }
  };
  walk(outDir);
  console.log(`[smoke] vite build ${Date.now() - buildStart}ms: ${builtFiles.join(', ')}`);

  // 3) 静态服务
  const { server, port, url } = await startStaticServer(outDir);
  console.log(`[smoke] serving ${url}`);

  const profileDir = mkdtempSync(path.join(os.tmpdir(), 'g3d-smoke-edge-'));
  const edge = launchEdge(edgePath, profileDir);
  const cdp = { conn: null };
  const consoleErrors = [];
  const logErrors = [];
  const exceptions = [];
  let screenshotPath = null;
  let reportPath = null;
  let report = null;
  let fatal = null;

  const hardTimer = setTimeout(() => {
    fatal = new Error(`smoke 超时（${pageTimeoutMs}ms）`);
    cdp.conn?.close();
  }, pageTimeoutMs);

  try {
    const wsUrl = await edge.wsUrlPromise;
    const conn = new CdpConnection(wsUrl);
    cdp.conn = conn;
    await conn.open();
    const version = await conn.send('Browser.getVersion');
    console.log(`[smoke] browser: ${version.product} | protocol ${version.protocolVersion}`);

    const { targetId } = await conn.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await conn.send('Target.attachToTarget', { targetId, flatten: true });
    const s = (method, params, timeoutMs) => conn.send(method, params, sessionId, timeoutMs);
    const evaluate = async (expression, { awaitPromise = false, timeoutMs = 30000 } = {}) => {
      const result = await s('Runtime.evaluate', { expression, awaitPromise, returnByValue: true }, timeoutMs);
      if (result.exceptionDetails) {
        const desc = result.exceptionDetails.exception?.description ?? result.exceptionDetails.text ?? 'evaluate exception';
        throw new Error(desc);
      }
      return result.result?.value;
    };

    conn.onEvent((message) => {
      if (message.sessionId !== sessionId) return;
      const { method, params } = message;
      if (method === 'Runtime.exceptionThrown') {
        exceptions.push(params.exceptionDetails?.exception?.description ?? params.exceptionDetails?.text ?? 'exception');
      } else if (method === 'Runtime.consoleAPICalled' && (params.type === 'error' || params.type === 'assert')) {
        consoleErrors.push(params.args?.map((a) => a.value ?? a.description ?? a.type).join(' ') ?? 'console.error');
      } else if (method === 'Log.entryAdded' && params.entry?.level === 'error') {
        logErrors.push(`${params.entry.source}: ${params.entry.text}${params.entry.url ? ` @ ${params.entry.url}` : ''}`);
      }
    });

    await s('Page.enable');
    await s('Runtime.enable');
    await s('Log.enable');
    await s('Network.enable');
    await s('Network.setCacheDisabled', { cacheDisabled: true });
    await s('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
      screenWidth: 390,
      screenHeight: 844,
    });
    await s('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

    const navStart = Date.now();
    await s('Page.navigate', { url });
    console.log(`[smoke] navigated, waiting for page checks...`);

    // 4) 轮询页面报告
    let lastProgressLog = 0;
    let readyState = null;
    const pollStart = Date.now();
    while (Date.now() - pollStart < pageTimeoutMs) {
      if (fatal) throw fatal;
      let snapshot;
      try {
        snapshot = await evaluate(
          'JSON.stringify({ done: !!window.__SMOKE_REPORT__?.done, ready: !!window.__SMOKE_REPORT__?.screenshotReady, checks: (window.__SMOKE_REPORT__?.checks ?? []).length, passed: (window.__SMOKE_REPORT__?.checks ?? []).filter(c => c.ok).length, errors: window.__SMOKE_REPORT__?.errors ?? [], hasFinish: typeof window.__SMOKE_FINISH__ === "function" })',
          { timeoutMs: 15000 },
        );
      } catch (error) {
        if (fatal) throw fatal;
        await new Promise((r) => setTimeout(r, 300));
        continue;
      }
      readyState = JSON.parse(snapshot);
      const now = Date.now();
      if (now - lastProgressLog > 5000) {
        lastProgressLog = now;
        console.log(`[smoke] ... ${Math.round((now - navStart) / 1000)}s checks=${readyState.passed}/${readyState.checks} errors=${readyState.errors.length}`);
      }
      if (readyState.done && !readyState.ready) break;
      if (readyState.ready) break;
      await new Promise((r) => setTimeout(r, 200));
    }

    if (!readyState) throw new Error('未能读取页面冒烟状态');
    if (!readyState.ready) {
      const raw = await evaluate('JSON.stringify(window.__SMOKE_REPORT__ ?? null)').catch(() => 'null');
      report = JSON.parse(raw);
      throw new Error(`页面未进入截图就绪状态（done=${readyState.done}）。errors=${JSON.stringify(report?.errors ?? [])}`);
    }
    console.log(`[smoke] page checks finished in ${Date.now() - navStart}ms (${readyState.passed}/${readyState.checks})`);

    // 5) 截图（最终画面：ultra + 主题 + HUD + Toast）
    mkdirSync(probesDir, { recursive: true });
    if (!noScreenshot) {
      const shot = await s('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false }, 60000);
      const png = Buffer.from(shot.data, 'base64');
      screenshotPath = path.join(probesDir, `${stamp}-render-smoke.png`);
      writeFileSync(screenshotPath, png);
      console.log(`[smoke] screenshot: ${path.relative(root, screenshotPath)} (${png.byteLength}B)`);
    }

    // 6) 释放断言
    const finished = await evaluate('window.__SMOKE_FINISH__().then(() => true)', { awaitPromise: true, timeoutMs: 30000 });
    if (finished !== true) throw new Error('__SMOKE_FINISH__ 未返回 true');
    const rawReport = await evaluate('JSON.stringify(window.__SMOKE_REPORT__)');
    report = JSON.parse(rawReport);
  } catch (error) {
    fatal = error;
    if (!report) {
      try {
        const raw = cdp.conn ? await cdp.conn.send('Runtime.evaluate', { expression: 'JSON.stringify(window.__SMOKE_REPORT__ ?? null)', returnByValue: true }).catch(() => null) : null;
        void raw;
      } catch {
        // ignore
      }
    }
  } finally {
    clearTimeout(hardTimer);
    try {
      if (cdp.conn) await cdp.conn.send('Browser.close', {}, undefined, 3000).catch(() => undefined);
    } catch {
      // ignore
    }
    cdp.conn?.close();
    try {
      edge.proc.kill();
    } catch {
      // ignore
    }
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 1500);
      edge.proc.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });
    });
    await new Promise((resolve) => server.close(() => resolve()));
    try {
      rmSync(profileDir, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
    } catch {
      // Windows 偶发占用，忽略
    }
    if (!keepDist) {
      try {
        rmSync(outDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
      } catch {
        // ignore
      }
    }
  }

  if (fatal) {
    console.error(`[smoke] FAILED: ${fatal.message}`);
    if (edge.getStderr()) console.error(`[smoke] edge stderr tail:\n${edge.getStderr().slice(-2000)}`);
  }

  if (report) {
    const failedChecks = report.checks.filter((c) => !c.ok);
    const allConsoleErrors = [...consoleErrors, ...logErrors];
    const ok = !fatal && report.ok && failedChecks.length === 0 && report.errors.length === 0 && allConsoleErrors.length === 0 && exceptions.length === 0;
    const output = {
      generatedAt: new Date().toISOString(),
      ok,
      page: {
        url,
        viewport: { width: 390, height: 844, deviceScaleFactor: 2, mobile: true },
      },
      screenshot: screenshotPath ? path.relative(root, screenshotPath).replaceAll('\\', '/') : null,
      checks: report.checks,
      passed: report.checks.filter((c) => c.ok).length,
      failed: failedChecks.length,
      errors: report.errors,
      consoleErrors,
      logErrors,
      exceptions,
      info: report.info,
      durationMs: report.info?.elapsedMs ?? null,
    };
    mkdirSync(probesDir, { recursive: true });
    reportPath = path.join(probesDir, `${stamp}-render-smoke.json`);
    writeFileSync(reportPath, `${JSON.stringify(output, null, 2)}\n`);

    for (const c of report.checks) {
      console.log(`[smoke] ${c.ok ? 'PASS' : 'FAIL'} ${c.name}`);
    }
    if (report.errors.length) console.error(`[smoke] page errors: ${JSON.stringify(report.errors)}`);
    if (exceptions.length) console.error(`[smoke] exceptions: ${JSON.stringify(exceptions)}`);
    if (consoleErrors.length) console.error(`[smoke] console errors: ${JSON.stringify(consoleErrors)}`);
    if (logErrors.length) console.error(`[smoke] log errors: ${JSON.stringify(logErrors)}`);
    console.log(`[smoke] report: ${path.relative(root, reportPath)} | ${output.passed}/${report.checks.length} checks | ok=${ok}`);
    if (!ok) process.exitCode = 1;
    return;
  }

  process.exitCode = 1;
}

main().catch((error) => {
  console.error(`[smoke] fatal: ${error?.stack ?? error}`);
  process.exitCode = 1;
});