import { readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { resolveAssetFile } from '../../packages/engine-adapters/src/asset-paths';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '../..');
const ASSET_PREFIX = '/forge-assets/';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.ktx2': 'image/ktx2',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.hdr': 'application/octet-stream',
  '.exr': 'application/octet-stream',
  '.map': 'application/json; charset=utf-8',
};

/**
 * 本地引擎资源服务：把 /forge-assets/... 映射到仓库里的两套引擎产物（只读、白名单目录、拦截穿越）。
 *  - /forge-assets/2d/runtimes/<file>            → engines/2d/apps/studio/public/runtimes/<file>
 *  - /forge-assets/3d/games/<slug>/<rel...>      → engines/3d/apps/<slug>/dist/<rel...>
 *  - /forge-assets/3d/bundles/<slug>/<file>      → engines/3d/.studio-bundles/<slug>/<file>
 *  - /forge-assets/3d/legal/<LICENSE|THIRD_PARTY_NOTICES.md> → engines/3d/<file>
 *  - /forge-assets/3d/shots/<slug>.png           → engines/3d/apps/studio/dist/shots/<slug>.png
 *  - /forge-assets/gamespec/<engine>/<slug>.json → gamespec/<engine>/<slug>.json（阶段 C 制作档案）
 *  - /forge-assets/assetforge/catalog.json       → assetforge/catalog.json（阶段 D 素材独立库）
 *  - /forge-assets/assetforge/ATTRIBUTION.md     → assetforge/ATTRIBUTION.md（素材署名总清单）
 *  - /forge-assets/assetforge/file/<app>/<rel...> → engines/3d/apps/<app>/public/<rel...>（素材下载原文件）
 * dev 与 preview 服务器行为一致；纯静态 build 产物需搭配同一中间件（vite preview）使用。
 */
function forgeEngines(): Plugin {
  const middleware = (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    const urlPath = (req.url ?? '').split('?')[0] ?? '';
    if (!urlPath.startsWith(ASSET_PREFIX)) {
      next();
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.statusCode = 405;
      res.end('Method Not Allowed');
      return;
    }
    const file = resolveAssetFile(REPO_ROOT, urlPath);
    if (!file) {
      res.statusCode = 404;
      res.end('Not Found');
      return;
    }
    stat(file)
      .then(async (st) => {
        if (!st.isFile()) {
          res.statusCode = 404;
          res.end('Not Found');
          return;
        }
        const data = await readFile(file);
        res.statusCode = 200;
        res.setHeader('Content-Type', MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream');
        res.setHeader('Content-Length', String(data.byteLength));
        res.setHeader('Cache-Control', 'no-store');
        res.end(req.method === 'HEAD' ? undefined : data);
      })
      .catch(() => {
        res.statusCode = 404;
        res.end('Not Found');
      });
  };
  return {
    name: 'specforge-engines',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig({
  root: HERE,
  base: './',
  plugins: [forgeEngines()],
  server: {
    host: '127.0.0.1',
    port: 5180,
    strictPort: false,
    fs: { allow: [REPO_ROOT] },
  },
  preview: {
    host: '127.0.0.1',
    port: 5180,
    strictPort: false,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
  },
});
