// Studio e2e 共用测试底座：静态服务器 + 无头 Edge CDP + 最小 ZIP 读取器
// 仅被 scripts/studio-e2e.mjs 使用，不参与任何运行时构建。
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function findEdge() {
  const candidates = [
    process.env.EDGE_PATH,
    process.env.G3D_BROWSER,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/microsoft-edge',
    '/usr/bin/microsoft-edge-stable',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);
  for (const c of candidates) if (existsSync(c)) return c;
  throw new Error('未找到 Edge / Chromium（可用 EDGE_PATH 或 G3D_BROWSER 指定浏览器路径）');
}

const MIME = new Map(Object.entries({
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
}));

/**
 * 起一个本地静态服务器，返回 { url, port, requests, close }。
 * root 目录下直接按路径服务；`mounts` 可把额外目录挂到子路径（如 /pwa/ → 解压目录）。
 */
export async function startStaticServer(rootDir, { mounts = {}, host = '127.0.0.1' } = {}) {
  const requests = [];
  const mountList = Object.entries(mounts)
    .map(([prefix, dir]) => ({ prefix: prefix.replace(/\/+$/, '') + '/', dir: path.resolve(dir) }))
    .sort((a, b) => b.prefix.length - a.prefix.length);
  const rootResolved = path.resolve(rootDir);

  const resolveFile = (pathname) => {
    let base = rootResolved;
    let rel = pathname;
    for (const m of mountList) {
      if (pathname === m.prefix.slice(0, -1) || pathname.startsWith(m.prefix)) {
        base = m.dir;
        rel = '/' + pathname.slice(m.prefix.length);
        break;
      }
    }
    let decoded;
    try { decoded = decodeURIComponent(rel); } catch { return null; }
    const abs = path.normalize(path.join(base, decoded));
    if (!abs.startsWith(base)) return null;
    return abs;
  };

  const server = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url ?? '/', 'http://localhost');
      requests.push(u.pathname);
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end('method'); return; }
      if (u.pathname === '/favicon.ico') {
        const fav = resolveFile('/favicon.ico');
        if (!fav || !(await fsp.stat(fav).catch(() => null))) { res.writeHead(204); res.end(); return; }
      }
      let file = resolveFile(u.pathname);
      if (!file) { res.writeHead(403); res.end('forbidden'); return; }
      let st = await fsp.stat(file).catch(() => null);
      if (st && st.isDirectory()) {
        file = path.join(file, 'index.html');
        st = await fsp.stat(file).catch(() => null);
      }
      if (!st || !st.isFile()) { res.writeHead(404, { 'content-type': 'text/plain' }); res.end('not found'); return; }
      const ext = path.extname(file).toLowerCase();
      const headers = {
        'content-type': MIME.get(ext) ?? 'application/octet-stream',
        'content-length': String(st.size),
        'cache-control': 'no-cache',
        'service-worker-allowed': '/',
      };
      if (ext === '.js' && /sw\.js$/.test(file)) headers['cache-control'] = 'no-cache';
      res.writeHead(200, headers);
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(file).pipe(res);
    } catch (error) {
      res.writeHead(500, { 'content-type': 'text/plain' });
      res.end(String(error));
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, host, resolve);
  });
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('static server 无端口');
  const port = addr.port;
  return {
    url: `http://${host}:${port}`,
    port,
    requests,
    async close() {
      // 先断开所有 keep-alive / 视频流连接再等 server.close：否则活跃连接会让 close 永久挂起（无头探针退出卡死）
      await new Promise((resolve) => {
        server.close(resolve);
        try { server.closeAllConnections?.(); } catch { /* ignore */ }
      });
    },
  };
}

export class CdpConnection {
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

export function launchEdge(edgePath, profileDir, { width = 1440, height = 960, extraArgs = [] } = {}) {
  const edgeArgs = [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking',
    '--disable-component-update', '--disable-sync', '--disable-translate', '--hide-scrollbars', '--mute-audio',
    '--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []), '--autoplay-policy=no-user-gesture-required',
    `--window-size=${width},${height}`, '--lang=zh-CN', ...extraArgs,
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
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
    proc.once('error', (error) => { clearTimeout(timer); reject(error); });
    proc.once('exit', (code) => { clearTimeout(timer); reject(new Error(`Edge 提前退出 code=${code}。stderr: ${stderrBuf.slice(-800)}`)); });
  });
  return { proc, wsUrlPromise };
}

/**
 * 在已连接的 browser CDP 上打开一个页面会话，返回常用助手。
 * 事件（异常 / console error / 加载失败）写入传入的 buckets。
 */
export async function openPage(conn, url, { width = 1440, height = 960, deviceScaleFactor = 1, mobile = false, buckets = null, enableNetwork = true } = {}) {
  const { targetId } = await conn.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await conn.send('Target.attachToTarget', { targetId, flatten: true });
  const s = (method, params, timeoutMs) => conn.send(method, params, sessionId, timeoutMs);
  const events = buckets ?? { exceptions: [], consoleErrors: [], loadingFailed: [] };
  conn.onEvent((message) => {
    if (message.sessionId !== sessionId || !message.method) return;
    if (message.method === 'Runtime.exceptionThrown') {
      const d = message.params?.exceptionDetails;
      events.exceptions.push((d?.exception?.description ?? d?.text ?? 'exception').slice(0, 400));
    } else if (message.method === 'Runtime.consoleAPICalled' && message.params?.type === 'error') {
      events.consoleErrors.push((message.params.args ?? []).map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 400));
    } else if (message.method === 'Log.entryAdded' && message.params?.entry?.level === 'error') {
      const e = message.params.entry;
      events.consoleErrors.push(`${e.source}: ${String(e.text).slice(0, 300)} ${e.url ?? ''}`.trim());
    } else if (message.method === 'Network.loadingFailed') {
      events.loadingFailed.push(`${message.params?.errorText ?? 'failed'} ${message.params?.type ?? ''}`.trim());
    }
  });
  await s('Page.enable');
  await s('Runtime.enable');
  await s('Log.enable');
  if (enableNetwork) await s('Network.enable');
  await s('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor, mobile,
    screenWidth: width, screenHeight: height,
    screenOrientation: { type: mobile ? 'portraitPrimary' : 'landscapePrimary', angle: mobile ? 0 : 90 },
  });
  const evaluate = async (expression, { awaitPromise = false, timeoutMs = 90000, userGesture = true } = {}) => {
    const result = await s('Runtime.evaluate', { expression, awaitPromise, returnByValue: true, userGesture }, timeoutMs);
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text ?? 'evaluate exception');
    return result.result?.value;
  };
  const evalJson = async (expr, opts) => {
    const raw = await evaluate(`JSON.stringify(${expr})`, opts);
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
  const screenshot = async (filePath, { fullPage = false } = {}) => {
    let clip;
    if (fullPage) {
      const metrics = await s('Page.getLayoutMetrics');
      const cs = metrics.cssContentSize;
      clip = { x: 0, y: 0, width: Math.ceil(cs.width), height: Math.ceil(Math.min(cs.height, 4200)), scale: 1 };
    }
    const shot = await s('Page.captureScreenshot', clip ? { format: 'png', clip, captureBeyondViewport: true } : { format: 'png' }, 30000);
    await fsp.mkdir(path.dirname(filePath), { recursive: true });
    await fsp.writeFile(filePath, Buffer.from(shot.data, 'base64'));
    return filePath;
  };
  const close = async () => {
    try { await conn.send('Target.closeTarget', { targetId }); } catch { /* ignore */ }
  };
  const goto = async (targetUrl, waitMs = 100) => {
    await s('Page.navigate', { url: targetUrl });
    if (waitMs) await sleep(waitMs);
  };
  return { targetId, sessionId, s, evaluate, evalJson, waitFor, screenshot, close, goto, events };
}

export async function withEdge(profilePrefix, fn) {
  const edgePath = findEdge();
  const profileDir = mkdtempSync(path.join(os.tmpdir(), profilePrefix));
  const edge = launchEdge(edgePath, profileDir);
  let conn = null;
  try {
    const wsUrl = await edge.wsUrlPromise;
    conn = new CdpConnection(wsUrl);
    await conn.open();
    const browser = (await conn.send('Browser.getVersion')).product ?? 'unknown';
    const result = await fn({ conn, browser, profileDir });
    return { browser, ...result };
  } finally {
    conn?.close();
    try { edge.proc.kill(); } catch { /* ignore */ }
    await sleep(300);
    try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

/**
 * 读取 ZIP（store / deflate），返回 Map<path, { data: Buffer, size: number }>。
 * 供 e2e 校验 Studio 导出的 PWA / 静态站点包内容，无第三方依赖。
 */
export function unzip(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const EOCD = 0x06054b50;
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i -= 1) {
    if (buf.readUInt32LE(i) === EOCD) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('ZIP: 找不到 EOCD');
  const count = buf.readUInt16LE(eocd + 10);
  let offset = buf.readUInt32LE(eocd + 16);
  if (offset === 0xffffffff) throw new Error('ZIP: 不支持 ZIP64');
  const entries = new Map();
  const utf8 = new TextDecoder('utf-8');
  for (let n = 0; n < count; n += 1) {
    if (buf.readUInt32LE(offset) !== 0x02014b50) throw new Error(`ZIP: 中央目录损坏 @${offset}`);
    const method = buf.readUInt16LE(offset + 10);
    const compSize = buf.readUInt32LE(offset + 20);
    const uncompSize = buf.readUInt32LE(offset + 24);
    const nameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    const localOffset = buf.readUInt32LE(offset + 42);
    const name = utf8.decode(buf.subarray(offset + 46, offset + 46 + nameLen));
    offset += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith('/')) { entries.set(name, { data: Buffer.alloc(0), size: 0 }); continue; }
    if (buf.readUInt32LE(localOffset) !== 0x04034b50) throw new Error(`ZIP: 本地文件头损坏 ${name}`);
    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(dataStart, dataStart + compSize);
    let data;
    if (method === 0) data = Buffer.from(raw);
    else if (method === 8) data = inflateRawSync(raw);
    else throw new Error(`ZIP: 不支持的压缩方式 ${method} (${name})`);
    if (data.length !== uncompSize) throw new Error(`ZIP: 大小不符 ${name} ${data.length} != ${uncompSize}`);
    entries.set(name, { data, size: data.length });
  }
  return entries;
}

export async function unzipToDir(zipPath, outDir) {
  const entries = unzip(await fsp.readFile(zipPath));
  await fsp.mkdir(outDir, { recursive: true });
  for (const [name, entry] of entries) {
    if (name.endsWith('/')) continue;
    const abs = path.normalize(path.join(outDir, name));
    if (!abs.startsWith(path.resolve(outDir))) throw new Error(`ZIP: 非法路径 ${name}`);
    await fsp.mkdir(path.dirname(abs), { recursive: true });
    await fsp.writeFile(abs, entry.data);
  }
  return entries;
}