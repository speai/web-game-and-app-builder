#!/usr/bin/env node
// 0.3.0 无头 Edge 可玩验收（scripts/smoke-lane-runner.mjs）
// 流程：Vite 构建 apps/lane-runner → 本地静态服务 → 无头 Edge（GPU/ANGLE，移动端仿真）→ 零依赖 CDP：
//   1) 390×844@2x 竖屏启动：ready / manifest / 10 GLB / 无报错 / 画质 ultra（后处理开启）
//   2) 设置面板：语言切换、画质切换、截图
//   3) 真实指令：换道 / 跳跃 / 滑铲 → 自动巡航 5s：分数与距离增长、HUD 与 dataset 同步、音频解码、截图
//   4) 暂停冻结 / 恢复继续 / 结算面板 / 新纪录落盘 / 返回主菜单
//   5) 每日挑战（固定种子、无计时）与计时冲刺（60s 倒计时）
//   6) 真实点击模式卡 → 倒计时 3-2-1-GO → 进入游玩
//   7) 计时冲刺连续穿 2 道主题门：赤岩峡谷 / 极光雪原 截图
//   8) 844×390 横屏 + 360×640 小竖屏：布局无溢出、触控按钮 ≥48px、可玩
// 产出：docs/probes/<date>-lane-runner-smoke.json + 多张 png 截图；全部通过退出码 0。
// 用法：node scripts/smoke-lane-runner.mjs [--no-build] [--timeout-ms=240000]

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const appDir = path.join(root, 'apps', 'lane-runner');
const distDir = path.join(appDir, 'dist');
const probesDir = path.join(root, 'docs', 'probes');
// 版本号从 apps/lane-runner/package.json 读取（0.4.0 起不再在脚本里写死，避免每次升版漏改）
const appVersion = JSON.parse(readFileSync(path.join(appDir, 'package.json'), 'utf8')).version;

const args = new Set(process.argv.slice(2));
const noBuild = args.has('--no-build');
const timeoutArg = [...args].find((a) => a.startsWith('--timeout-ms='));
const hardTimeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 240000;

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
      res.writeHead(200, { 'content-type': mimeFor(file), 'cache-control': 'no-store', 'content-length': data.byteLength });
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
      /* ignore */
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
    '--autoplay-policy=no-user-gesture-required',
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
  if (!noBuild) {
    const { build } = await import('vite');
    const t0 = Date.now();
    await build({ root: appDir, configFile: path.join(appDir, 'vite.config.ts'), logLevel: 'warn' });
    console.log(`[lane-smoke] vite build ${Date.now() - t0}ms`);
  }
  if (!existsSync(path.join(distDir, 'index.html'))) throw new Error('缺少 apps/lane-runner/dist，请先构建');

  const edgePath = findEdge();
  const { server, url } = await startStaticServer(distDir);
  const profileDir = mkdtempSync(path.join(os.tmpdir(), 'g3d-lane-edge-'));
  const edge = launchEdge(edgePath, profileDir);
  const cdp = { conn: null };

  const consoleErrors = [];
  const logErrors = [];
  const exceptions = [];
  const checks = [];
  const shots = [];
  const stageSamples = [];
  const notes = {};
  let stagePeak = null;
  let loadMs = null;
  let fatal = null;

  const check = (name, ok, detail = '') => {
    checks.push({ name, ok: !!ok, detail: String(detail) });
    console.log(`[lane-smoke] ${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  };

  const hardTimer = setTimeout(() => {
    fatal = new Error(`lane-runner smoke 超时（${hardTimeoutMs}ms）`);
    cdp.conn?.close();
  }, hardTimeoutMs);

  try {
    const wsUrl = await edge.wsUrlPromise;
    const conn = new CdpConnection(wsUrl);
    cdp.conn = conn;
    await conn.open();
    const version = await conn.send('Browser.getVersion');
    notes.browser = version.product;

    const { targetId } = await conn.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await conn.send('Target.attachToTarget', { targetId, flatten: true });
    const s = (method, params, timeoutMs) => conn.send(method, params, sessionId, timeoutMs);

    const evaluate = async (expression, { awaitPromise = false, timeoutMs = 30000, userGesture = false } = {}) => {
      const result = await s('Runtime.evaluate', { expression, awaitPromise, returnByValue: true, userGesture }, timeoutMs);
      if (result.exceptionDetails) {
        const desc = result.exceptionDetails.exception?.description ?? result.exceptionDetails.text ?? 'evaluate exception';
        throw new Error(desc);
      }
      return result.result?.value;
    };
    const evalJson = async (expr) => {
      const raw = await evaluate(`JSON.stringify(${expr})`);
      return raw === undefined ? null : JSON.parse(raw);
    };
    const st = () => evalJson('window.__laneRunner.getState()');
    const click = (selector) =>
      evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)}); if(!el) return false; el.click(); return true;})()`, { userGesture: true });
    const waitFor = async (predicate, timeoutMs, label = '') => {
      const t0 = Date.now();
      while (Date.now() - t0 < timeoutMs) {
        if (fatal) throw fatal;
        const ok = await evaluate(`(()=>{try{return !!(${predicate});}catch(e){return false;}})()`).catch(() => false);
        if (ok) return true;
        await sleep(110);
      }
      throw new Error(`waitFor 超时（${label || predicate}，${timeoutMs}ms）`);
    };
    const shot = async (name) => {
      const res = await s('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false }, 60000);
      const png = Buffer.from(res.data, 'base64');
      mkdirSync(probesDir, { recursive: true });
      const file = path.join(probesDir, `${stamp}-lane-runner-${name}.png`);
      writeFileSync(file, png);
      shots.push({ name, file: path.relative(root, file).replaceAll('\\', '/'), bytes: png.byteLength });
      console.log(`[lane-smoke] shot ${name} (${png.byteLength}B)`);
    };
    const recordStage = async (label) => {
      const stats = await evalJson('window.__laneRunner.stageStats()');
      if (!stats) return null;
      const sample = {
        label,
        quality: stats.quality,
        postfx: stats.postfx,
        postfxActive: stats.postfxState?.active ?? null,
        flags: stats.postfxState?.flags ?? null,
        dpr: stats.dpr,
        width: stats.width,
        height: stats.height,
        calls: stats.calls,
        triangles: stats.triangles,
        points: stats.points,
        geometries: stats.geometries,
        textures: stats.textures,
        programs: stats.programs,
        frameMs: Math.round((stats.frameMs ?? 0) * 100) / 100,
      };
      stageSamples.push(sample);
      if (!stagePeak) stagePeak = { ...sample };
      else {
        stagePeak.calls = Math.max(stagePeak.calls, sample.calls);
        stagePeak.triangles = Math.max(stagePeak.triangles, sample.triangles);
        stagePeak.textures = Math.max(stagePeak.textures, sample.textures);
        stagePeak.geometries = Math.max(stagePeak.geometries, sample.geometries);
        stagePeak.programs = Math.max(stagePeak.programs, sample.programs);
        stagePeak.points = Math.max(stagePeak.points, sample.points);
      }
      return sample;
    };
    const setViewport = async (width, height) => {
      await s('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 2,
        mobile: true,
        screenWidth: width,
        screenHeight: height,
        screenOrientation: { type: width > height ? 'landscapePrimary' : 'portraitPrimary', angle: width > height ? 90 : 0 },
      });
      await s('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await sleep(650);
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
    await setViewport(390, 844);

    // ------------------------------------------------------------------ 1) 启动
    const navStart = Date.now();
    await s('Page.navigate', { url: `${url}?probe=1&capture=1&governor=0` });
    await waitFor("window.__laneRunner && window.__laneRunner.ready === true && document.getElementById('app')?.dataset.ready === '1'", 90000, 'boot ready');
    loadMs = Date.now() - navStart;
    // 等启动屏淡出移除（无头页面的定时器可能被 1s 对齐，最多等 5s）+ 若干帧
    await waitFor("!document.getElementById('boot')", 5000, 'boot overlay removed').catch(() => undefined);
    await sleep(900);
    let s0 = await st();
    const bootInfo = await evalJson(`(()=>{const app=document.getElementById('app'); const c=document.getElementById('gl'); return {
      version: window.__laneRunner.version, errors: window.__laneRunner.errors.slice(),
      manifestOk: app.dataset.manifestOk, sw: app.dataset.sw ?? null, bootGone: !document.getElementById('boot'),
      canvasW: c.width, canvasH: c.height, canvasCssW: c.clientWidth, canvasCssH: c.clientHeight,
      menuHidden: document.getElementById('screen-menu').hidden,
      modeCards: document.querySelectorAll('.lr-mode[data-mode]').length,
      title: document.querySelector('.lr-menu__title')?.textContent ?? '',
      touchButtons: document.querySelectorAll('.lr-tbtn[data-cmd]').length,
      htmlLang: document.documentElement.lang,
      innerW: window.innerWidth, innerH: window.innerHeight,
      i18nLeak: /\b(menu|mode|common|settings|howto|result|pause|hud)\.[a-zA-Z]/.test(document.getElementById('screen-menu').innerText),
    };})()`);
    notes.boot = bootInfo;
    check('启动就绪：phase=menu 且 __laneRunner.ready', s0.phase === 'menu' && bootInfo.version === appVersion, `version=${bootInfo.version} phase=${s0.phase} loadMs=${loadMs}`);
    check('启动屏已移除、主菜单可见', bootInfo.bootGone && bootInfo.menuHidden === false);
    check('PWA manifest 自检通过', bootInfo.manifestOk === '1', `manifestOk=${bootInfo.manifestOk} sw=${bootInfo.sw}`);
    check('3 张模式卡 + 4 个触控按钮就位', bootInfo.modeCards === 3 && bootInfo.touchButtons === 4, `cards=${bootInfo.modeCards} touch=${bootInfo.touchButtons}`);
    check('主菜单文案无 i18n key 泄漏（如 menu.play）', bootInfo.i18nLeak === false, `leak=${bootInfo.i18nLeak}`);
    check('画布按 DPR2 铺满 390×844（780×1688）', bootInfo.canvasW === 780 && bootInfo.canvasH === 1688, `canvas=${bootInfo.canvasW}x${bootInfo.canvasH}`);
    check('页面零 error 收集', bootInfo.errors.length === 0, JSON.stringify(bootInfo.errors));
    const sBoot = await recordStage('boot-menu');

    // ------------------------------------------------------------------ 2) 设置面板 / 画质 ultra / 语言
    await evaluate("window.__laneRunner.openSheet('settings')", { userGesture: true });
    await sleep(300);
    await shot('settings');
    const sheetInfo = await evalJson(`(()=>{const sh=document.querySelector('.lr-sheet'); const p=sh?.querySelector('.lr-sheet__panel'); return {open: sh && !sh.hidden, h: p?.getBoundingClientRect().height ?? 0, title: sh?.querySelector('.lr-sheet__title')?.textContent ?? ''};})()`);
    check('设置面板打开且渲染', sheetInfo.open === true && sheetInfo.h > 100, `title=${sheetInfo.title} h=${sheetInfo.h}`);
    const hasUltra = await evalJson(`!!document.querySelector('[data-seg="quality"][data-value="ultra"]')`);
    if (hasUltra) {
      // 即使 auto 已解析为 ultra，也显式点选一次，验证设置项落盘与切档路径
      await click('[data-seg="quality"][data-value="ultra"]');
      await sleep(700);
    }
    const ultraStage = await recordStage('settings-ultra');
    const afterUltra = await st();
    check('画质拉到 ultra 且后处理链激活（SSAO + Bloom + SMAA，DPR 2.0）', afterUltra.quality === 'ultra' && afterUltra.qualitySetting === 'ultra' && ultraStage?.postfxActive === true && ultraStage?.flags?.ssao === true && ultraStage?.flags?.bloom === true && ultraStage?.flags?.smaa === true && ultraStage?.dpr === 2, `quality=${afterUltra.quality} setting=${afterUltra.qualitySetting} dpr=${ultraStage?.dpr} flags=${JSON.stringify(ultraStage?.flags)}`);
    // 语言切换
    await click('[data-seg="lang"][data-value="en"]');
    await sleep(250);
    const enInfo = await evalJson(`({lang: document.documentElement.lang, title: document.querySelector('.lr-menu__title')?.textContent ?? ''})`);
    await click('[data-seg="lang"][data-value="zh"]');
    await sleep(250);
    const zhInfo = await evalJson(`({lang: document.documentElement.lang, title: document.querySelector('.lr-menu__title')?.textContent ?? ''})`);
    notes.i18n = { en: enInfo, zh: zhInfo };
    check('中英切换生效', enInfo.lang === 'en' && zhInfo.lang === 'zh-CN' && enInfo.title !== zhInfo.title && enInfo.title.length > 0, `en="${enInfo.title}"(${enInfo.lang}) zh="${zhInfo.title}"(${zhInfo.lang})`);
    await evaluate("window.__laneRunner.closeSheet()", { userGesture: true });
    await sleep(450);
    await shot('menu');

    // ------------------------------------------------------------------ 3) 真实指令 + 自动巡航
    await evaluate("window.__laneRunner.start('endless', { seed: 777, startTheme: 0, skipCountdown: true })", { userGesture: true });
    await waitFor("window.__laneRunner.getState().phase === 'playing'", 3000, 'enter playing');
    await sleep(120);
    const lane0 = (await st()).lane;
    await evaluate("window.__laneRunner.cmd('lane-left')");
    await sleep(130);
    const laneL = (await st()).lane;
    await evaluate("window.__laneRunner.cmd('lane-right')");
    await sleep(130);
    const laneM = (await st()).lane;
    await evaluate("window.__laneRunner.cmd('lane-right')");
    await sleep(130);
    const laneR = (await st()).lane;
    await evaluate("window.__laneRunner.cmd('lane-left')");
    await sleep(130);
    const laneBack = (await st()).lane;
    check('换道指令：左/右/右/左 → 0/1/2/1', lane0 === 1 && laneL === 0 && laneM === 1 && laneR === 2 && laneBack === 1, `${lane0}→${laneL}→${laneM}→${laneR}→${laneBack}`);
    await evaluate("window.__laneRunner.cmd('jump')");
    await sleep(120);
    const jumpSt = await st();
    await sleep(780);
    const landSt = await st();
    check('跳跃指令：离地并落回地面', (jumpSt.grounded === false || jumpSt.y > 0.15) && landSt.grounded === true, `midY=${jumpSt.y.toFixed(2)} grounded(mid)=${jumpSt.grounded} grounded(after)=${landSt.grounded}`);
    await evaluate("window.__laneRunner.cmd('slide')");
    await sleep(130);
    const slideSt = await st();
    await sleep(620);
    const slideEnd = await st();
    check('滑铲指令：滑铲约 560ms 后恢复', slideSt.sliding === true && slideEnd.sliding === false, `mid=${slideSt.sliding} after=${slideEnd.sliding}`);
    // 自动巡航
    await evaluate("window.__laneRunner.setAutoInput(true)");
    await sleep(5200);
    const sPlay = await st();
    const hudInfo = await evalJson(`(()=>{const app=document.getElementById('app'); const c=document.getElementById('gl'); return {
      scoreText: document.querySelector('.lr-hud2__value')?.textContent ?? '',
      distText: Array.from(document.querySelectorAll('.lr-pill')).map(e=>e.textContent).join('|'),
      playingAttr: app.dataset.playing ?? null, resultAttr: app.dataset.result ?? null,
      hudVisible: getComputedStyle(document.querySelector('.lr-hud2')).display !== 'none' && getComputedStyle(document.querySelector('.lr-hud2')).opacity !== '0',
      touchVisible: (()=>{const b=document.querySelector('.lr-tbtn--jump'); if(!b) return false; const r=b.getBoundingClientRect(); const cs=getComputedStyle(b); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width >= 48 && r.height >= 48 && r.bottom <= window.innerHeight + 1 && r.right <= window.innerWidth + 1;})(),
      canvasW: c.width, canvasH: c.height,
    };})()`);
    notes.play = { state: sPlay, hud: hudInfo };
    check('自动巡航 5.2s 仍在游玩且分数/距离推进', sPlay.phase === 'playing' && sPlay.score > 50 && sPlay.dist > 50, `score=${sPlay.score} dist=${sPlay.dist} speed=${sPlay.speed.toFixed(1)}`);
    check('HUD 分数与 dataset.score 同步', hudInfo.scoreText.replace(/,/g, '') === String(sPlay.score) && sPlay.scoreAttr === String(sPlay.score), `hud="${hudInfo.scoreText}" attr=${sPlay.scoreAttr}`);
    check('游玩态：data-playing=1、HUD 可见、触控按钮 ≥48px 在屏内', hudInfo.playingAttr === '1' && hudInfo.hudVisible && hudInfo.touchVisible === true);
    check('音频已解锁并完成预解码', sPlay.audio?.unlocked === true && (sPlay.audio?.decoded ?? 0) >= 20, `unlocked=${sPlay.audio?.unlocked} decoded=${sPlay.audio?.decoded} music=${sPlay.audio?.music} cues=${sPlay.audio?.stats?.cuesPlayed}`);
    await recordStage('portrait-neon-play');
    await shot('play');

    // ------------------------------------------------------------------ 4) 暂停 / 恢复 / 结算
    await evaluate('window.__laneRunner.pause()', { userGesture: true });
    await sleep(220);
    const p1 = await st();
    const pauseInfo = await evalJson(`({hidden: document.getElementById('screen-pause').hidden, title: document.querySelector('#screen-pause .lr-panel__title')?.textContent ?? ''})`);
    await recordStage('pause');
    await shot('pause');
    await sleep(450);
    const p2 = await st();
    check('暂停：进入 paused、面板可见、距离冻结', p1.phase === 'paused' && pauseInfo.hidden === false && p2.dist === p1.dist && p2.dist > 0, `dist=${p1.dist}→${p2.dist} title=${pauseInfo.title}`);
    await evaluate('window.__laneRunner.resume()', { userGesture: true });
    await sleep(450);
    const p3 = await st();
    check('恢复：回到 playing 且距离继续增长', p3.phase === 'playing' && p3.dist > p2.dist, `dist=${p2.dist}→${p3.dist}`);
    await evaluate('window.__laneRunner.forceFinish()', { userGesture: true });
    await sleep(200);
    const dying = await st();
    await waitFor("window.__laneRunner.getState().phase === 'result'", 4000, 'result phase');
    await sleep(300);
    const r1 = await st();
    const resultInfo = await evalJson(`(()=>{const app=document.getElementById('app'); return {
      hidden: document.getElementById('screen-result').hidden,
      score: document.querySelector('.lr-result__score')?.textContent ?? '',
      grid: document.querySelector('.lr-result__grid')?.children.length ?? 0,
      record: document.querySelector('#screen-result .lr-panel__badge, #screen-result .lr-result__record')?.textContent ?? '',
      resultAttr: app.dataset.result ?? null, lastScore: app.dataset.lastScore ?? null,
      bestKeys: Object.keys(localStorage).filter(k=>k.includes('lane-runner:best')),
      bestRaw: localStorage.getItem('g3d:lane-runner:best:endless'),
      announce: document.querySelector('[aria-live]')?.textContent ?? '',
      menuTouchHidden: getComputedStyle(document.querySelector('.lr-touch')).display === 'none' || !document.querySelector('.lr-touch').classList.contains('is-live'),
    };})()`);
    notes.result = { state: r1, dom: resultInfo };
    check('死亡 950ms 后进入结算：面板可见、分数>0、7 格统计', dying.phase === 'dying' && r1.phase === 'result' && resultInfo.hidden === false && resultInfo.grid === 7 && r1.summary?.score > 0, `phase=${dying.phase}→${r1.phase} summaryScore=${r1.summary?.score} grid=${resultInfo.grid}`);
    check('新纪录判定与本地落盘（endless）', r1.summary?.isNewRecord === true && r1.isNewRecord === true && typeof resultInfo.bestRaw === 'string' && JSON.parse(resultInfo.bestRaw).score === r1.summary.score, `bestRaw=${resultInfo.bestRaw}`);
    check('结算态：data-result=1、触控层收起', resultInfo.resultAttr === '1' && resultInfo.menuTouchHidden === true);
    await recordStage('portrait-result');
    await shot('result');

    // 菜单返回 + 最高分显示
    await evaluate('window.__laneRunner.toMenu()', { userGesture: true });
    await waitFor("window.__laneRunner.getState().phase === 'menu'", 3000, 'back to menu');
    await sleep(500);
    const menuBest = await evalJson(`({top: document.querySelector('.lr-topbar__v')?.textContent ?? '', state: window.__laneRunner.getState().best, attr: document.getElementById('app').dataset.result ?? null})`);
    check('返回主菜单：最高分刷新、data-result 清除', menuBest.state === r1.summary.score && menuBest.top.replace(/,/g, '') === String(r1.summary.score) && menuBest.attr === null, `top=${menuBest.top} best=${menuBest.state}`);

    // ------------------------------------------------------------------ 5) 每日挑战
    await evaluate("window.__laneRunner.start('daily', { skipCountdown: true })", { userGesture: true });
    await waitFor("window.__laneRunner.getState().phase === 'playing'", 3000, 'daily playing');
    await evaluate('window.__laneRunner.setAutoInput(true)');
    await sleep(1000);
    const dailySt = await st();
    const dailyUi = await evalJson(`({pill: document.querySelector('.lr-pill--daily')?.textContent ?? '', bestKey: localStorage.getItem('g3d:lane-runner:best:daily')?.slice(0, 120) ?? '', startTheme: window.__laneRunner.getState().dailySeed ?? null})`);
    await evaluate('window.__laneRunner.forceFinish()', { userGesture: true });
    await waitFor("window.__laneRunner.getState().phase === 'result'", 4000, 'daily result');
    await sleep(250);
    const dailyRes = await st();
    check('每日挑战：无倒计时计时器、模式正确', dailySt.mode === 'daily' && dailySt.timeLeftMs === -1, `mode=${dailySt.mode} timeLeftMs=${dailySt.timeLeftMs} pill="${dailyUi.pill}"`);
    check('每日挑战：结算写入当日 dailyKey 纪录', /^\d{4}-\d{2}-\d{2}$/.test(dailyRes.summary?.dailyKey ?? '') && dailyRes.summary?.score > 0 && (await evalJson("!!localStorage.getItem('g3d:lane-runner:best:daily')")), `dailyKey=${dailyRes.summary?.dailyKey} score=${dailyRes.summary?.score}`);
    await evaluate('window.__laneRunner.toMenu()', { userGesture: true });
    await waitFor("window.__laneRunner.getState().phase === 'menu'", 3000, 'menu after daily');
    await sleep(350);

    // ------------------------------------------------------------------ 6) 真实点击模式卡 → 倒计时
    await evaluate('window.__laneRunner.setAutoInput(false)');
    const clicked = await click('.lr-mode[data-mode="time-rush"]');
    await sleep(260);
    const c1 = await st();
    const cdSeen = [];
    const tCount = Date.now();
    let sawCountdownVisible = false;
    while (Date.now() - tCount < 4800) {
      const info = await evalJson(`({phase: window.__laneRunner.getState().phase, text: document.querySelector('.lr-countdown')?.textContent ?? '', cls: document.querySelector('.lr-countdown')?.className ?? '', hidden: getComputedStyle(document.querySelector('.lr-countdown')).opacity})`);
      if (info.cls.includes('is-show')) sawCountdownVisible = true;
      if (info.text && !cdSeen.includes(info.text.trim())) cdSeen.push(info.text.trim());
      if (info.phase === 'playing') break;
      await sleep(150);
    }
    const c2 = await st();
    notes.countdown = { seen: cdSeen, visible: sawCountdownVisible };
    check('点击模式卡进入倒计时（starting）→ 自动进入游玩', clicked === true && c1.phase === 'starting' && c2.phase === 'playing', `afterClick=${c1.phase} afterWait=${c2.phase}`);
    check('倒计时序列可见（3/2/1/GO 或准备）', sawCountdownVisible && cdSeen.length >= 2, `texts=${JSON.stringify(cdSeen)}`);
    check('计时冲刺：60s 计时器生效', c2.mode === 'time-rush' && c2.timeLeftMs > 50000 && c2.timeLeftMs <= 60000, `timeLeftMs=${Math.round(c2.timeLeftMs)}`);
    await evaluate('window.__laneRunner.toMenu()', { userGesture: true });
    await waitFor("window.__laneRunner.getState().phase === 'menu'", 3000, 'menu after countdown');
    await sleep(300);

    // ------------------------------------------------------------------ 7) 三主题穿越（计时冲刺，seed 4242，从霓虹城出发）
    await evaluate("window.__laneRunner.start('time-rush', { seed: 4242, startTheme: 0, skipCountdown: true })", { userGesture: true });
    await evaluate('window.__laneRunner.setAutoInput(true)');
    let gotCanyon = false;
    let gotSnow = false;
    let restarts = 0;
    let slotSamples = 0;
    const slotBad = [];
    const themeT0 = Date.now();
    let lastTheme = 0;
    while (Date.now() - themeT0 < 62000) {
      const cur = await st();
      const sr = await evalJson('window.__laneRunner.slots()');
      if (sr && cur.phase === 'playing') {
        slotSamples += 1;
        if (!sr.coveredPlayer || !sr.coveredCamera) slotBad.push({ dist: cur.dist, ...sr });
      }
      if (cur.phase === 'result') {
        await sleep(300);
        await evaluate("window.__laneRunner.start('time-rush', { seed: 4242, startTheme: 0, skipCountdown: true })", { userGesture: true });
        await evaluate('window.__laneRunner.setAutoInput(true)');
        restarts += 1;
        await sleep(400);
        continue;
      }
      if (cur.phase === 'playing' && cur.theme !== lastTheme) {
        lastTheme = cur.theme;
        console.log(`[lane-smoke] theme → ${cur.theme} @ dist=${cur.dist} t=${((Date.now() - themeT0) / 1000).toFixed(1)}s`);
        await sleep(1600); // 等主题插值收敛
        if (cur.theme === 1 && !gotCanyon) {
          gotCanyon = true;
          await recordStage('canyon');
          await shot('canyon');
        } else if (cur.theme === 2 && !gotSnow) {
          gotSnow = true;
          await recordStage('snow');
          await shot('snow');
          break;
        }
      }
      await sleep(200);
    }
    notes.themes = { gotCanyon, gotSnow, restarts };
    check('主题门 1：霓虹城 → 赤岩峡谷', gotCanyon, `restarts=${restarts}`);
    check('主题门 2：赤岩峡谷 → 极光雪原', gotSnow, `restarts=${restarts}`);
    check('环境块首尾相接：玩家与镜头脚下全程有路面（无回收空洞）', slotSamples >= 30 && slotBad.length === 0, `samples=${slotSamples} bad=${slotBad.length}${slotBad.length ? ` first=${JSON.stringify(slotBad[0])}` : ''}`);
    await evaluate('window.__laneRunner.forceFinish()', { userGesture: true }).catch(() => undefined);
    await sleep(1400);
    await evaluate('window.__laneRunner.toMenu()', { userGesture: true }).catch(() => undefined);
    await waitFor("window.__laneRunner.getState().phase === 'menu'", 4000, 'menu after themes').catch(() => undefined);
    await sleep(500);

    // ------------------------------------------------------------------ 8) 横屏 844×390
    await setViewport(844, 390);
    const ls1 = await st();
    const lsMenu = await evalJson(`(()=>{const app=document.getElementById('app'); const m=document.querySelector('.lr-modes'); const cards=Array.from(document.querySelectorAll('.lr-mode')).map(e=>{const r=e.getBoundingClientRect(); return {w:Math.round(r.width), h:Math.round(r.height), top:Math.round(r.top), bottom:Math.round(r.bottom)};}); return {
      innerW: innerWidth, innerH: innerHeight, scrollW: document.documentElement.scrollWidth, phase: app.dataset.phase,
      cards, canvasW: document.getElementById('gl').width, canvasH: document.getElementById('gl').height,
      menuScrollable: (()=>{const s=document.getElementById('screen-menu'); return s.scrollHeight > s.clientHeight;})(),
    };})()`);
    notes.landscapeMenu = lsMenu;
    check('横屏 844×390：画布重设为 1688×780、无横向溢出、phase=menu', lsMenu.innerW === 844 && lsMenu.innerH === 390 && lsMenu.canvasW === 1688 && lsMenu.canvasH === 780 && lsMenu.scrollW <= 845 && ls1.phase === 'menu', `canvas=${lsMenu.canvasW}x${lsMenu.canvasH} scrollW=${lsMenu.scrollW}`);
    check('横屏：3 张模式卡并排/可见', lsMenu.cards.length === 3 && lsMenu.cards.every((c) => c.w >= 150 && c.h >= 60), JSON.stringify(lsMenu.cards.map((c) => `${c.w}x${c.h}`)));
    await shot('landscape-menu');
    await evaluate("window.__laneRunner.start('endless', { seed: 99, startTheme: 0, skipCountdown: true })", { userGesture: true });
    await evaluate('window.__laneRunner.setAutoInput(true)');
    await sleep(2800);
    const lsPlay = await st();
    const lsUi = await evalJson(`(()=>{const b=document.querySelector('.lr-tbtn--jump'); const r=b.getBoundingClientRect(); const cs=getComputedStyle(b); const hud=document.querySelector('.lr-hud2'); const hr=hud.getBoundingClientRect(); return {
      touchShown: cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.5, bw: Math.round(r.width), bh: Math.round(r.height), br: Math.round(r.right), bb: Math.round(r.bottom),
      buttons: Array.from(document.querySelectorAll('.lr-tbtn')).map(e=>{const q=e.getBoundingClientRect(); return {cmd:e.dataset.cmd, x:Math.round(q.left), y:Math.round(q.top), w:Math.round(q.width), h:Math.round(q.height)};}),
      hud: {x:Math.round(hr.left), y:Math.round(hr.top), w:Math.round(hr.width), h:Math.round(hr.height)},
      scrollW: document.documentElement.scrollWidth, innerW: innerWidth, innerH: innerHeight,
      safeBottom: getComputedStyle(document.getElementById('app')).getPropertyValue('--lr-safe-b') || '',
    };})()`);
    notes.landscapePlay = { state: lsPlay, ui: lsUi };
    check('横屏游玩：2.8s 后 playing、分数>0、无横向溢出', lsPlay.phase === 'playing' && lsPlay.score > 0 && lsUi.scrollW <= lsUi.innerW + 1, `score=${lsPlay.score} dist=${lsPlay.dist} scrollW=${lsUi.scrollW}`);
    check('横屏：4 个触控按钮显示且在屏内 ≥48px', lsUi.touchShown === true && lsUi.buttons.length === 4 && lsUi.buttons.every((b) => b.w >= 48 && b.h >= 48 && b.x >= 0 && b.y >= 0 && b.x + b.w <= 845 && b.y + b.h <= 391), JSON.stringify(lsUi.buttons.map((b) => `${b.cmd}:${b.w}x${b.h}@${b.x},${b.y}`)));
    const lb = Object.fromEntries(lsUi.buttons.map((b) => [b.cmd, b]));
    const lsLayoutOk = !!(lb.slide && lb.jump && lb['lane-left'] && lb['lane-right'])
      && lb.slide.x < 844 * 0.3 && lb.slide.x + lb.slide.w < 844 * 0.4
      && lb.jump.x > 844 * 0.6 && lb.jump.x + lb.jump.w > 844 * 0.7
      && lb['lane-left'].x < 844 * 0.3 && lb['lane-right'].x + lb['lane-right'].w > 844 * 0.7
      && lb.slide.y < lb['lane-left'].y && lb.jump.y < lb['lane-right'].y;
    check('横屏触控：滑铲在左拇指侧、跳跃在右拇指侧，中央让给赛道视野', lsLayoutOk, `slide=@${lb.slide?.x},${lb.slide?.y} jump=@${lb.jump?.x},${lb.jump?.y} L=@${lb['lane-left']?.x},${lb['lane-left']?.y} R=@${lb['lane-right']?.x},${lb['lane-right']?.y}`);
    await recordStage('landscape-play');
    const lsStage = stageSamples[stageSamples.length - 1];
    check('横屏游玩：场景块重建成功（三角面 > 8000，回归：长跑后回菜单/开新局槽位复位）', lsStage && lsStage.triangles > 8000, `tris=${lsStage?.triangles} calls=${lsStage?.calls}`);
    await shot('landscape-play');
    await evaluate('window.__laneRunner.forceFinish()', { userGesture: true }).catch(() => undefined);
    await sleep(1400);
    await shot('landscape-result');
    const lsRes = await evalJson(`(()=>{const p=document.querySelector('#screen-result .lr-panel'); const r=p.getBoundingClientRect(); return {phase: window.__laneRunner.getState().phase, hidden: document.getElementById('screen-result').hidden, w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom), innerH: innerHeight, scrollH: p.scrollHeight, clientH: p.clientHeight};})()`);
    notes.landscapeResult = lsRes;
    check('横屏结算：面板在屏内且可滚动容纳', lsRes.phase === 'result' && lsRes.hidden === false && lsRes.top >= -1 && lsRes.w <= 844, JSON.stringify(lsRes));
    await evaluate('window.__laneRunner.toMenu()', { userGesture: true }).catch(() => undefined);
    await waitFor("window.__laneRunner.getState().phase === 'menu'", 4000, 'menu after landscape').catch(() => undefined);
    await sleep(450);

    // ------------------------------------------------------------------ 9) 小竖屏 360×640
    await setViewport(360, 640);
    const sm1 = await evalJson(`(()=>{const cards=Array.from(document.querySelectorAll('.lr-mode')).map(e=>{const r=e.getBoundingClientRect(); return {w:Math.round(r.width), h:Math.round(r.height), bottom:Math.round(r.bottom)};}); return {phase: window.__laneRunner.getState().phase, innerW: innerWidth, innerH: innerHeight, scrollW: document.documentElement.scrollWidth, cards, canvasW: document.getElementById('gl').width, canvasH: document.getElementById('gl').height};})()`);
    notes.smallMenu = sm1;
    check('360×640：画布 720×1280、无横向溢出、模式卡完整宽度', sm1.canvasW === 720 && sm1.canvasH === 1280 && sm1.scrollW <= 361 && sm1.cards.length === 3 && sm1.cards.every((c) => c.w >= 300), JSON.stringify(sm1.cards.map((c) => `${c.w}x${c.h}`)));
    await shot('small-menu');
    await evaluate("window.__laneRunner.start('endless', { seed: 1234, startTheme: 1, skipCountdown: true })", { userGesture: true });
    await evaluate('window.__laneRunner.setAutoInput(true)');
    await sleep(2600);
    const smPlay = await st();
    const smUi = await evalJson(`(()=>{const btns=Array.from(document.querySelectorAll('.lr-tbtn')).map(e=>{const q=e.getBoundingClientRect(); return {cmd:e.dataset.cmd, x:Math.round(q.left), y:Math.round(q.top), w:Math.round(q.width), h:Math.round(q.height)};}); const pause=document.querySelector('.lr-hud2__pause').getBoundingClientRect(); const sc=document.querySelector('.lr-hud2__score').getBoundingClientRect(); const overlap=(a,b)=>!(a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top); return {btns, pause:{x:Math.round(pause.left),y:Math.round(pause.top),w:Math.round(pause.width),h:Math.round(pause.height)}, score:{x:Math.round(sc.left),y:Math.round(sc.top),w:Math.round(sc.width),h:Math.round(sc.height)}, pauseOverlapsScore: overlap(pause, sc), scrollW: document.documentElement.scrollWidth, innerW: innerWidth, innerH: innerHeight};})()`);
    notes.smallPlay = { state: smPlay, ui: smUi };
    check('360×640 游玩（赤岩峡谷开局）：playing、分数>0、触控键全在屏内 ≥48px', smPlay.phase === 'playing' && smPlay.score > 0 && smPlay.theme === 1 && smUi.btns.length === 4 && smUi.btns.every((b) => b.w >= 48 && b.h >= 48 && b.x >= 0 && b.y >= 0 && b.x + b.w <= 361 && b.y + b.h <= 641), JSON.stringify(smUi.btns.map((b) => `${b.cmd}:${b.w}x${b.h}@${b.x},${b.y}`)));
    check('360×640：HUD 暂停键不与分数重叠且 ≥40px', smUi.pauseOverlapsScore === false && smUi.pause.w >= 40 && smUi.pause.h >= 40, `pause=${JSON.stringify(smUi.pause)} score=${JSON.stringify(smUi.score)}`);
    await recordStage('small-canyon-play');
    const smStage = stageSamples[stageSamples.length - 1];
    check('360×640 游玩：场景块重建成功（三角面 > 8000）', smStage && smStage.triangles > 8000, `tris=${smStage?.triangles} calls=${smStage?.calls}`);
    await shot('small-play');
    await evaluate('window.__laneRunner.forceFinish()', { userGesture: true }).catch(() => undefined);
    await sleep(1400);
    await evaluate('window.__laneRunner.toMenu()', { userGesture: true }).catch(() => undefined);
    await sleep(400);

    // ------------------------------------------------------------------ 汇总
    const nonUltra = stageSamples.filter((x) => x.quality !== 'ultra');
    check('全流程保持 ultra 画质（?governor=0 关闭自动降档）', nonUltra.length === 0, `降档样本=${nonUltra.map((x) => `${x.label}:${x.quality}`).join(',') || '无'}`);
    const finalInfo = await evalJson(`(()=>({errors: window.__laneRunner.errors.slice(), resources: performance.getEntriesByType('resource').filter(r => (r.responseStatus || 200) >= 400).map(r => r.name + ':' + r.responseStatus), resourcesCount: performance.getEntriesByType('resource').length}))()`);
    notes.resources = finalInfo;
    check('全流程页面零错误、零失败资源请求', finalInfo.errors.length === 0 && finalInfo.resources.length === 0, `errors=${JSON.stringify(finalInfo.errors)} badRes=${JSON.stringify(finalInfo.resources)} resources=${finalInfo.resourcesCount}`);
    notes.stagePeak = stagePeak;
    notes.bootStage = sBoot;
  } catch (error) {
    fatal = error;
    console.error(`[lane-smoke] ERROR: ${error?.stack ?? error}`);
    check('探针流程未中断', false, String(error?.message ?? error));
  } finally {
    clearTimeout(hardTimer);
    try {
      if (cdp.conn) await cdp.conn.send('Browser.close', {}, undefined, 3000).catch(() => undefined);
    } catch {
      /* ignore */
    }
    cdp.conn?.close();
    try {
      edge.proc.kill();
    } catch {
      /* ignore */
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
      /* ignore */
    }
  }

  const pageErrors = notes.resources?.errors ?? [];
  const badResources = notes.resources?.resources ?? [];
  const allConsoleErrors = [...consoleErrors, ...logErrors];
  const failed = checks.filter((c) => !c.ok);
  const ok = !fatal && failed.length === 0 && pageErrors.length === 0 && badResources.length === 0 && allConsoleErrors.length === 0 && exceptions.length === 0 && checks.length >= 20;
  const report = {
    generatedAt: new Date().toISOString(),
    ok,
    version: appVersion,
    probe: 'lane-runner playable smoke',
    browser: notes.browser ?? null,
    loadMs,
    checks,
    passed: checks.filter((c) => c.ok).length,
    failed: failed.length,
    stage: stagePeak,
    stageSamples,
    shots,
    notes,
    errors: { page: pageErrors, badResources, consoleErrors, logErrors, exceptions },
    durationMs: Date.now() - new Date(reportStart).getTime(),
  };
  mkdirSync(probesDir, { recursive: true });
  const reportPath = path.join(probesDir, `${stamp}-lane-runner-smoke.json`);
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(`[lane-smoke] report: ${path.relative(root, reportPath).replaceAll('\\', '/')} | ${report.passed}/${checks.length} checks | ok=${ok}`);
  if (pageErrors.length) console.error(`[lane-smoke] page errors: ${JSON.stringify(pageErrors)}`);
  if (badResources.length) console.error(`[lane-smoke] bad resources: ${JSON.stringify(badResources)}`);
  if (exceptions.length) console.error(`[lane-smoke] exceptions: ${JSON.stringify(exceptions)}`);
  if (consoleErrors.length) console.error(`[lane-smoke] console errors: ${JSON.stringify(consoleErrors)}`);
  if (logErrors.length) console.error(`[lane-smoke] log errors: ${JSON.stringify(logErrors)}`);
  if (!ok) process.exitCode = 1;
}

const reportStart = new Date().toISOString();
main().catch((error) => {
  console.error(`[lane-smoke] fatal: ${error?.stack ?? error}`);
  process.exitCode = 1;
});