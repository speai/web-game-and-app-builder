#!/usr/bin/env node
// 本地静态站点服务器：用与 GitHub Pages 相同的纯静态方式托管 dist-site/（支持单段 Range，方便 <video> 预览与导出下载）。
//   node scripts/serve-site.mjs [--dir dist-site] [--port 5198]
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (f, d) => {
  const i = args.indexOf(f);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};
const DIR = path.resolve(ROOT, opt('--dir', 'dist-site'));
const PORT = Number(opt('--port', process.env.PORT || 5198));
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.ktx2': 'image/ktx2', '.wasm': 'application/wasm',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.hdr': 'application/octet-stream', '.exr': 'application/octet-stream', '.map': 'application/json; charset=utf-8',
};
const server = http.createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); res.end('Method Not Allowed'); return; }
    let urlPath;
    try { urlPath = decodeURIComponent((req.url || '/').split('?')[0]); } catch { res.writeHead(400); res.end('Bad Request'); return; }
    if (urlPath.endsWith('/')) urlPath += 'index.html';
    const file = path.resolve(DIR, '.' + urlPath);
    if (file !== DIR && !file.startsWith(DIR + path.sep)) { res.writeHead(403); res.end('Forbidden'); return; }
    let st;
    try { st = await fsp.stat(file); } catch { st = null; }
    if (!st || !st.isFile()) {
      // GitHub Pages 行为：未知路径返回 404.html（有则用，无则纯文本）
      const fallback = path.join(DIR, '404.html');
      if (fs.existsSync(fallback) && !path.extname(urlPath)) {
        const body = await fsp.readFile(fallback);
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': String(body.length) });
        res.end(req.method === 'HEAD' ? undefined : body);
      } else {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
      }
      return;
    }
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (m) {
        let start = m[1] === '' ? Math.max(0, st.size - Number(m[2] || 0)) : Number(m[1]);
        let end = m[1] !== '' && m[2] !== '' ? Number(m[2]) : st.size - 1;
        if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= st.size) {
          res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); res.end(); return;
        }
        end = Math.min(end, st.size - 1);
        res.writeHead(206, { 'Content-Type': type, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
        if (req.method === 'HEAD') { res.end(); return; }
        fs.createReadStream(file, { start, end }).pipe(res);
        return;
      }
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': String(st.size), 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(file).pipe(res);
  } catch (err) {
    res.writeHead(500); res.end(String(err));
  }
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(`[serve-site] http://127.0.0.1:${PORT}/ → ${DIR}`);
});
