#!/usr/bin/env node
// scripts/lib-headless.mjs —— 0.5.0 新增：tilt-maze 系列验收脚本共用的「零依赖无头 Edge + 静态服务 + CDP」小工具
// 不引入任何 npm 依赖（Node 22 全局 WebSocket / fetch 直连 CDP）；只被 smoke-tilt-maze / tilt-maze-pwa / tilt-maze-adapt / tilt-maze-shots 复用。
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const root = path.resolve(here, '..');
export const probesDir = path.join(root, 'docs', 'probes');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function localDateStamp() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function findEdge() {
  const candidates = [
    process.env.G3D_EDGE_PATH,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ].filter(Boolean);
  for (const p of candidates) if (existsSync(p)) return p;
  throw new Error('未找到 Edge/Chrome 可执行文件，可设置环境变量 G3D_EDGE_PATH');
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

export function startStaticServer(distDir) {
  const server = http.createServer((req, res) => {
    try {
      const u = new URL(req.url ?? '/', 'http://x');
      let rel = decodeURIComponent(u.pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.resolve(distDir, `.${rel}`);
      if (!file.startsWith(path.resolve(distDir))) {
        res.writeHead(403);
        res.end('forbidden');
        return;
      }
      if (!existsSync(file) || !statSync(file).isFile()) {
        res.writeHead(404, { 'content-type': 'text/plain' });
        res.end('not found');
        return;
      }
      res.writeHead(200, {
        'content-type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
        'cache-control': 'no-store',
      });
      res.end(readFileSync(file));
    } catch (error) {
      res.writeHead(500);
      res.end(String(error));
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      resolve({ server, port, url: `http://127.0.0.1:${port}/` });
    });
  });
}

export function launchEdge(edgePath, profileDir, extraArgs = []) {
  const args = [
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
    '--autoplay-policy=no-user-gesture-required',
    '--window-size=430,932',
    '--lang=zh-CN',
    ...extraArgs,
    'about:blank',
  ];
  const proc = spawn(edgePath, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  let buf = '';
  const wsUrl = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Edge 未在 25s 内报告 DevTools 地址：${buf.slice(-600)}`)), 25000);
    proc.stderr.setEncoding('utf8');
    proc.stderr.on('data', (chunk) => {
      buf = (buf + chunk).slice(-16000);
      const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    proc.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    proc.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Edge 提前退出 code=${code}：${buf.slice(-600)}`));
    });
  });
  return { proc, wsUrl };
}

export class Cdp {
  constructor(url) {
    this.url = url;
    this.id = 1;
    this.pending = new Map();
    this.handlers = [];
    this.ws = null;
  }
  open() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(this.url);
      this.ws = ws;
      ws.addEventListener('open', () => resolve());
      ws.addEventListener('error', () => reject(new Error('CDP WebSocket error')));
      ws.addEventListener('message', (ev) => {
        let msg;
        try {
          msg = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data));
        } catch {
          return;
        }
        if (typeof msg.id === 'number') {
          const p = this.pending.get(msg.id);
          if (!p) return;
          this.pending.delete(msg.id);
          clearTimeout(p.timer);
          if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message ?? JSON.stringify(msg.error)}`));
          else p.resolve(msg.result ?? {});
        } else {
          for (const h of this.handlers) h(msg);
        }
      });
    });
  }
  onEvent(handler) {
    this.handlers.push(handler);
  }
  send(method, params = {}, sessionId, timeoutMs = 30000) {
    const id = this.id++;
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
      /* ignore */
    }
  }
}

const ALLOWED_CONSOLE = [/Fullscreen request denied/i, /fullscreen/i, /Permissions policy/i, /AudioContext was not allowed to start/i, /play\(\) failed because the user/i];
export const isAllowedConsole = (text) => ALLOWED_CONSOLE.some((re) => re.test(text));

/**
 * 打开一个页面会话：新 target + 设备仿真 + 错误采集 + 常用求值辅助。
 */
export async function openPage(conn, opts = {}) {
  const { width = 390, height = 844, dpr = 2, mobile = true, orientation = null } = opts;
  const { targetId } = await conn.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await conn.send('Target.attachToTarget', { targetId, flatten: true });
  const s = (m, p, t) => conn.send(m, p, sessionId, t);
  const exceptions = [];
  const consoleErrors = [];
  const logErrors = [];
  const loadingFailed = [];
  const httpErrors = [];
  const allowedConsole = [];
  conn.onEvent((msg) => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      exceptions.push(d?.exception?.description ?? d?.text ?? 'unknown exception');
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      const text = msg.params.args.map((a) => a.value ?? a.description ?? a.type).join(' ');
      if (isAllowedConsole(text)) allowedConsole.push(text);
      else consoleErrors.push(text);
    } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      const text = msg.params.entry.text ?? '';
      if (isAllowedConsole(text)) allowedConsole.push(text);
      else logErrors.push(`${msg.params.entry.url ?? ''} ${text}`.trim());
    } else if (msg.method === 'Network.loadingFailed' && !msg.params.canceled) {
      loadingFailed.push(`${msg.params.errorText ?? 'failed'} ${msg.params.type ?? ''}`.trim());
    } else if (msg.method === 'Network.responseReceived' && msg.params.response?.status >= 400) {
      httpErrors.push(`${msg.params.response.status} ${msg.params.response.url}`);
    }
  });
  await s('Page.enable');
  await s('Runtime.enable');
  await s('Log.enable');
  await s('Network.enable');
  await s('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: dpr,
    mobile,
    screenWidth: width,
    screenHeight: height,
    screenOrientation: orientation ?? { type: width >= height ? 'landscapePrimary' : 'portraitPrimary', angle: width >= height ? 90 : 0 },
  });
  await s('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

  const evaluate = async (expression, { awaitPromise = false, timeoutMs = 30000 } = {}) => {
    const r = await s('Runtime.evaluate', { expression, returnByValue: true, awaitPromise, userGesture: true }, undefined, timeoutMs);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result?.value;
  };
  const evalJson = async (expression, opts2) => {
    const raw = await evaluate(expression, opts2);
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  };
  const waitFor = async (pred, ms, label) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const ok = await evaluate(`(()=>{try{return !!(${pred})}catch(e){return false}})()`).catch(() => false);
      if (ok) return true;
      await sleep(120);
    }
    throw new Error(`waitFor timeout (${ms}ms): ${label}`);
  };
  const screenshot = async (file, fullPage = false) => {
    const r = await s('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false }, undefined, 60000);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, Buffer.from(r.data, 'base64'));
    return file;
  };
  const setMetrics = async (w, h, scale = 2, isMobile = true) => {
    await s('Emulation.setDeviceMetricsOverride', {
      width: w,
      height: h,
      deviceScaleFactor: scale,
      mobile: isMobile,
      screenWidth: w,
      screenHeight: h,
      screenOrientation: { type: w >= h ? 'landscapePrimary' : 'portraitPrimary', angle: w >= h ? 90 : 0 },
    });
  };
  const navigate = async (url, timeoutMs = 90000) => {
    let loaded = false;
    const handler = (msg) => {
      if (msg.sessionId === sessionId && msg.method === 'Page.loadEventFired') loaded = true;
    };
    conn.onEvent(handler);
    await s('Page.navigate', { url }, undefined, timeoutMs);
    const t0 = Date.now();
    while (!loaded && Date.now() - t0 < timeoutMs) await sleep(100);
  };
  return { s, sessionId, targetId, evaluate, evalJson, waitFor, screenshot, setMetrics, navigate, exceptions, consoleErrors, logErrors, loadingFailed, httpErrors, allowedConsole };
}

export function createProfile(prefix = 'g3d-tilt-') {
  return mkdtempSync(path.join(os.tmpdir(), prefix));
}

export async function cleanup(conn, edge, server, profile) {
  try {
    await conn?.send('Browser.close');
  } catch {
    /* ignore */
  }
  try {
    edge?.proc?.kill();
  } catch {
    /* ignore */
  }
  try {
    server?.close();
  } catch {
    /* ignore */
  }
  await sleep(500);
  try {
    if (profile) rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
  } catch {
    /* ignore */
  }
}