import { defineConfig, type Plugin } from 'vite';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..', '..');

interface FlagshipRef {
  slug: string;
  order: number;
  dist: string;
  shot: string;
  shotName: string;
}

const FLAGSHIPS: readonly FlagshipRef[] = [
  { slug: 'lane-runner', order: 1, dist: 'apps/lane-runner/dist', shot: 'docs/shots/lane-runner/390x844-ultra.png', shotName: 'lane-runner.png' },
  { slug: 'tilt-maze', order: 2, dist: 'apps/tilt-maze/dist', shot: 'docs/shots/tilt-maze/390x844-ultra.png', shotName: 'tilt-maze.png' },
  { slug: 'whack3d', order: 3, dist: 'apps/whack3d/dist', shot: 'docs/shots/whack3d/390x844-ultra.png', shotName: 'whack3d.png' },
  { slug: 'hoops', order: 4, dist: 'apps/hoops/dist', shot: 'docs/shots/hoops/01-390x844-ultra-street-aim.png', shotName: 'hoops.png' },
  { slug: 'hop-platform', order: 5, dist: 'apps/hop-platform/dist', shot: 'docs/shots/hop-platform/390x844-ultra.png', shotName: 'hop-platform.png' },
  { slug: 'match3-3d', order: 6, dist: 'apps/match3-3d/dist', shot: 'docs/shots/match3-3d/390x844-ultra.png', shotName: 'match3-3d.png' },
  { slug: 'sokoban3d', order: 7, dist: 'apps/sokoban3d/dist', shot: 'docs/shots/sokoban3d/390x844-ultra.png', shotName: 'sokoban3d.png' },
  { slug: 'diorama', order: 8, dist: 'apps/diorama/dist', shot: 'docs/shots/diorama/390x844-ultra.png', shotName: 'diorama.png' },
  { slug: 'cube-turn', order: 9, dist: 'apps/cube-turn/dist', shot: 'docs/shots/cube-turn/390x844-ultra.png', shotName: 'cube-turn.png' },
  { slug: 'bowling', order: 10, dist: 'apps/bowling/dist', shot: 'docs/shots/bowling/390x844-ultra.png', shotName: 'bowling.png' },
  { slug: 'escape-room', order: 11, dist: 'apps/escape-room/dist', shot: 'docs/shots/escape-room/390x844-ultra.png', shotName: 'escape-room.png' },
  { slug: 'td3d', order: 12, dist: 'apps/td3d/dist', shot: 'docs/shots/td3d/390x844-ultra.png', shotName: 'td3d.png' },
  { slug: 'pool3d', order: 13, dist: 'apps/pool3d/dist', shot: 'docs/shots/pool3d/390x844-ultra.png', shotName: 'pool3d.png' },
  { slug: 'golf3d', order: 14, dist: 'apps/golf3d/dist', shot: 'docs/shots/golf3d/390x844-ultra.png', shotName: 'golf3d.png' },
  { slug: 'rhythm3d', order: 15, dist: 'apps/rhythm3d/dist', shot: 'docs/shots/rhythm3d/390x844-ultra.png', shotName: 'rhythm3d.png' },
  { slug: 'room-decor', order: 16, dist: 'apps/room-decor/dist', shot: 'docs/shots/room-decor/390x844-ultra.png', shotName: 'room-decor.png' },
  { slug: 'kart-lap', order: 17, dist: 'apps/kart-lap/dist', shot: 'docs/shots/kart-lap/390x844-ultra.png', shotName: 'kart-lap.png' },
  { slug: 'idle-mine3d', order: 18, dist: 'apps/idle-mine3d/dist', shot: 'docs/shots/idle-mine3d/390x844-ultra.png', shotName: 'idle-mine3d.png' },
  { slug: 'hidden3d', order: 19, dist: 'apps/hidden3d/dist', shot: 'docs/shots/hidden3d/390x844-ultra.png', shotName: 'hidden3d.png' },
  { slug: 'rogue3d', order: 20, dist: 'apps/rogue3d/dist', shot: 'docs/shots/rogue3d/390x844-ultra.png', shotName: 'rogue3d.png' },
];

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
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
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.ktx2': 'image/ktx2',
  '.mp3': 'audio/mpeg',
  '.wasm': 'application/wasm',
  '.mp4': 'video/mp4',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

function safeJoin(root: string, rel: string): string | null {
  const target = path.resolve(root, rel);
  const base = path.resolve(root);
  if (target !== base && !target.startsWith(base + path.sep)) return null;
  return target;
}

/** 把 Studio 根的 ./games/<slug>/…、./shots/<slug>.png、./bundles/<slug>/…、./legal/… 映射到仓库内真实文件。 */
function resolveAsset(urlPath: string): string | null {
  const clean = decodeURIComponent(urlPath.split('?')[0] ?? '');
  let m = /^\/games\/([a-z0-9-]+)\/(.*)$/.exec(clean);
  if (m) {
    const f = FLAGSHIPS.find((x) => x.slug === m![1]);
    if (!f) return null;
    const rel = m[2] === '' ? 'index.html' : m[2]!;
    const fromDist = safeJoin(path.join(repoRoot, f.dist), rel);
    if (fromDist && existsSync(fromDist)) return fromDist;
    // 过场视频 / 模型预览是素材库资产：模板 dist 不含过场视频，开发服务器回退到 app public 源目录
    const fromPublic = safeJoin(path.join(repoRoot, 'apps', f.slug, 'public'), rel);
    if (fromPublic && existsSync(fromPublic)) return fromPublic;
    return fromDist;
  }
  m = /^\/shots\/([a-z0-9-]+)\.png$/.exec(clean);
  if (m) {
    const f = FLAGSHIPS.find((x) => x.slug === m![1]);
    return f ? path.join(repoRoot, f.shot) : null;
  }
  m = /^\/bundles\/([a-z0-9-]+)\/([A-Za-z0-9._-]+)$/.exec(clean);
  if (m) {
    const f = FLAGSHIPS.find((x) => x.slug === m![1]);
    return f ? safeJoin(path.join(repoRoot, '.studio-bundles', f.slug), m[2]!) : null;
  }
  if (clean === '/legal/LICENSE') return path.join(repoRoot, 'LICENSE');
  if (clean === '/legal/THIRD_PARTY_NOTICES.md') return path.join(repoRoot, 'THIRD_PARTY_NOTICES.md');
  return null;
}

function copyDirInto(src: string, dest: string): void {
  if (!existsSync(src)) return;
  cpSync(src, dest, { recursive: true, force: true });
}

function listFiles(dir: string, base = dir, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) listFiles(full, base, out);
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

function studioPlugin(): Plugin {
  let outDir = '';
  return {
    name: 'g3d-studio-assets',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? '';
        if (!/^\/(games|shots|bundles|legal)\//.test(url)) return next();
        const file = resolveAsset(url);
        if (!file || !existsSync(file) || !statSync(file).isFile()) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/plain; charset=utf-8');
          res.end(`studio asset not found: ${url}`);
          return;
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-store');
        res.end(readFileSync(file));
      });
    },
    closeBundle() {
      if (!outDir) return;
      const report: Record<string, unknown> = { generatedAt: new Date().toISOString(), games: {}, shots: {}, bundles: {}, legal: [] };
      for (const f of FLAGSHIPS) {
        const src = path.join(repoRoot, f.dist);
        if (!existsSync(path.join(src, 'index.html'))) throw new Error(`[studio] 缺少 ${f.dist}/index.html —— 先运行 npm run build:${f.slug}`);
        copyDirInto(src, path.join(outDir, 'games', f.slug));
        // 素材库过场视频（片头轻量 / 片头高清母版 / 片尾 / 开局转场）：模板默认 dist 不含它们，
        // 这里从 app public 拷入 Studio 分发目录，供素材库面板预览与导出自选加载
        for (const videoName of ['intro.mp4', 'intro-master.mp4', 'outro.mp4', 'transition.mp4']) {
          const videoSrc = path.join(repoRoot, 'apps', f.slug, 'public', 'assets', 'video', videoName);
          if (!existsSync(videoSrc)) continue;
          const videoDest = path.join(outDir, 'games', f.slug, 'assets', 'video', videoName);
          mkdirSync(path.dirname(videoDest), { recursive: true });
          cpSync(videoSrc, videoDest);
        }
        const shotSrc = path.join(repoRoot, f.shot);
        if (!existsSync(shotSrc)) throw new Error(`[studio] 缺少截图 ${f.shot}`);
        mkdirSync(path.join(outDir, 'shots'), { recursive: true });
        cpSync(shotSrc, path.join(outDir, 'shots', f.shotName));
        (report.games as Record<string, unknown>)[f.slug] = listFiles(path.join(outDir, 'games', f.slug)).length;
        (report.shots as Record<string, unknown>)[f.slug] = statSync(shotSrc).size;
        const bsrc = path.join(repoRoot, '.studio-bundles', f.slug);
        if (!existsSync(path.join(bsrc, 'manifest.json'))) throw new Error(`[studio] 缺少 .studio-bundles/${f.slug} —— 先运行 npm run studio:bundles`);
        copyDirInto(bsrc, path.join(outDir, 'bundles', f.slug));
        (report.bundles as Record<string, unknown>)[f.slug] = statSync(path.join(bsrc, 'app.js')).size;
      }
      for (const name of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) {
        const src = path.join(repoRoot, name);
        mkdirSync(path.join(outDir, 'legal'), { recursive: true });
        cpSync(src, path.join(outDir, 'legal', name));
        (report.legal as string[]).push(name);
      }
      mkdirSync(outDir, { recursive: true });
      writeFileSync(path.join(outDir, 'studio-build.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [studioPlugin()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: false,
    cssCodeSplit: false,
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 900,
  },
  server: {
    host: '127.0.0.1',
    port: 5180,
    strictPort: false,
  },
  preview: {
    host: '127.0.0.1',
    port: 4180,
  },
});