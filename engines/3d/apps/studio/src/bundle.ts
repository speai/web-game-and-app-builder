// Studio 浏览器端取数：按需拉取旗舰模板的构建产物（dist 文件 + 单入口 bundle）与法律文本。
// 所有导出都在本地浏览器内完成，不经过任何服务器。

import type { TemplateBundle, TemplateSlug } from '@games3d/studio-core';

export const STUDIO_VERSION = '1.1.0';

interface BundleManifest {
  slug: string;
  version: string;
  appJs: { bytes: number; sha256: string };
  appCss: { bytes: number; sha256: string };
  distFiles: Array<{ path: string; bytes: number }>;
  distBytes: number;
}

const bundleCache = new Map<string, Promise<TemplateBundle>>();
let legalCache: Promise<{ license: string; notices: string }> | null = null;

export function clearBundleCache(): void {
  bundleCache.clear();
}

function encodePath(rel: string): string {
  return rel.split('/').map(encodeURIComponent).join('/');
}

async function fetchBytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`加载失败 ${url}（HTTP ${res.status}）`);
  return new Uint8Array(await res.arrayBuffer());
}

async function fetchText(url: string): Promise<string> {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`加载失败 ${url}（HTTP ${res.status}）`);
  return res.text();
}

export function loadLegal(): Promise<{ license: string; notices: string }> {
  if (!legalCache) {
    legalCache = Promise.all([fetchText('./legal/LICENSE'), fetchText('./legal/THIRD_PARTY_NOTICES.md')])
      .then(([license, notices]) => ({ license, notices }))
      .catch((err) => {
        // 法律文本缺失不应阻断导出（licenses.html/json 仍会随包生成），但记录到控制台
        console.warn('[studio] legal files unavailable', err);
        return { license: '', notices: '' };
      });
  }
  return legalCache;
}

/** 拉取（并缓存）某模板的完整导出 bundle：dist 全量文件 + app.js/app.css 单入口产物。 */
export function loadBundle(slug: TemplateSlug): Promise<TemplateBundle> {
  const cached = bundleCache.get(slug);
  if (cached) return cached;
  const task = (async (): Promise<TemplateBundle> => {
    const manifest = JSON.parse(await fetchText(`./bundles/${slug}/manifest.json`)) as BundleManifest;
    const [js, css] = await Promise.all([fetchText(`./bundles/${slug}/app.js`), fetchText(`./bundles/${slug}/app.css`)]);
    // 分批并发拉取 dist 文件，避免一次性打满连接
    const files: Array<{ path: string; data: Uint8Array }> = [];
    const list = manifest.distFiles ?? [];
    const batch = 10;
    for (let i = 0; i < list.length; i += batch) {
      const slice = list.slice(i, i + batch);
      const loaded = await Promise.all(
        slice.map(async (f) => ({ path: f.path, data: await fetchBytes(`./games/${slug}/${encodePath(f.path)}`) })),
      );
      files.push(...loaded);
    }
    const indexFile = files.find((f) => f.path === 'index.html');
    if (!indexFile) throw new Error(`bundle ${slug} 缺少 index.html`);
    const html = new TextDecoder().decode(indexFile.data);
    return { slug, version: manifest.version || STUDIO_VERSION, html, js, css, files };
  })();
  bundleCache.set(slug, task);
  task.catch(() => bundleCache.delete(slug));
  return task;
}

export function bytesToBlob(bytes: Uint8Array, mime: string): Blob {
  return new Blob([bytes as unknown as BlobPart], { type: mime });
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}