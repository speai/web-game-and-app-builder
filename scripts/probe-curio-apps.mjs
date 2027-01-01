// 48 个 Curio 应用独立探针入口（调试/分批用；正式全量由 npm run probe:webapps 统一执行）。
// 用法：npm run workbench:build && node scripts/probe-curio-apps.mjs [--slug=sound-garden,dream-luggage] [--limit=4]
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import { withEdge, openPage, sleep, unzip } from '../engines/3d/scripts/studio-harness.mjs';
import { loadCurioContracts, runCurioApp } from './lib/webapps-harness.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..');
const DIST = path.join(REPO_ROOT, 'apps', 'workbench', 'dist');
const PROBES = path.join(REPO_ROOT, 'docs', 'probes');
const REPORT = process.env.CURIO_REPORT ? path.resolve(process.env.CURIO_REPORT) : path.join(PROBES, '2027-01-01-curio-webapps.json');
const SHOTS_DIR = path.join(PROBES, 'webapps-2027-01-01');

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('[probe-curio-apps] 缺少 apps/workbench/dist —— 先运行 npm run workbench:build');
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

const MIME = { '.html': 'text/html; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.txt': 'text/plain; charset=utf-8' };
function serveZip(zipMap) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let name = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname).replace(/^\/+/, '');
      if (!name) name = 'index.html';
      if (name === 'favicon.ico') { res.writeHead(204); res.end(); return; }
      const item = zipMap.get(name);
      if (!item) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(name).toLowerCase()] || 'application/octet-stream', 'Content-Length': item.data.length, 'Cache-Control': 'no-store', 'Connection': 'close' });
      res.end(item.data);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ url: `http://127.0.0.1:${port}/index.html`, close: () => new Promise((r) => { server.close(() => r()); server.closeAllConnections?.(); }) });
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

const args = process.argv.slice(2);
const slugsArg = args.find((a) => a.startsWith('--slug='))?.slice(7);
const limitArg = Number(args.find((a) => a.startsWith('--limit='))?.slice(8) || 0);
let contracts = await loadCurioContracts(REPO_ROOT);
if (slugsArg) { const want = slugsArg.split(',').map((s) => s.trim()).filter(Boolean); contracts = contracts.filter((c) => want.includes(c.slug)); }
if (limitArg > 0) contracts = contracts.slice(0, limitArg);

const server = await preview({ configFile: path.join(REPO_ROOT, 'apps', 'workbench', 'vite.config.ts'), preview: { host: '127.0.0.1', port: 5194, strictPort: false, open: false } });
const baseUrl = server.resolvedUrls?.local?.[0] ?? 'http://127.0.0.1:5194/';
const report = { startedAt: new Date().toISOString(), baseUrl, suite: 'curio-48', apps: {}, checks: [] };

try {
  await withEdge('forge-curio-', async ({ conn, browser }) => {
    report.browser = browser;
    const dlDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'forge-curio-dl-'));
    await conn.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dlDir, eventsEnabled: true });
    const buckets = { exceptions: [], consoleErrors: [], loadingFailed: [] };
    const page = await openPage(conn, 'about:blank', { width: 1440, height: 900, deviceScaleFactor: 1, buckets });
    const appBuckets = { exceptions: [], consoleErrors: [], loadingFailed: [] };
    const appPage = await openPage(conn, 'about:blank', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true, buckets: appBuckets, enableNetwork: false });
    const ctx = { page, appPage, conn, baseUrl, shotsDir: SHOTS_DIR, add, report, openPage, unzip, sleep, buckets, appBuckets, dlDir, waitDownload, serveZip, touchTap };
    for (const contract of contracts) await runCurioApp(ctx, contract);
    report.console = { exceptions: buckets.exceptions, consoleErrors: buckets.consoleErrors.filter((t) => !/favicon/i.test(t)) };
    add('Curio 探针工作台全程零未捕获异常 / 零控制台错误', report.console.exceptions.length === 0 && report.console.consoleErrors.length === 0, `ex=${report.console.exceptions.length} ce=${report.console.consoleErrors.length}`);
    await page.close();
    await appPage.close();
    if (!process.env.CURIO_KEEP) await fsp.rm(dlDir, { recursive: true, force: true }).catch(() => {}); else console.log('KEEP downloads:', dlDir);
  });
} catch (err) {
  failed += 1;
  add('Curio 探针未抛异常', false, err instanceof Error ? (err.stack ?? err.message) : String(err));
} finally {
  await server.close();
}

report.finishedAt = new Date().toISOString();
report.total = checks.length;
report.passed = checks.filter((c) => c.ok).length;
report.failed = failed;
report.checks = checks;
await fsp.mkdir(path.dirname(REPORT), { recursive: true });
await fsp.writeFile(REPORT, JSON.stringify(report, null, 2));
console.log(`\n[probe-curio-apps] ${report.passed}/${report.total} 通过 → ${path.relative(REPO_ROOT, REPORT)}`);
process.exit(failed > 0 ? 1 : 0);
