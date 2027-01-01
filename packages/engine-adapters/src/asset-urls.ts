/**
 * 本地引擎静态资源的 URL 约定（浏览器 / 适配器共用）。
 * 开发服务器（apps/workbench/vite.config.ts）与 Node 测试源（asset-source.ts）都按这套前缀解析到磁盘。
 */
export const ASSET_PREFIX = '/forge-assets';

export function runtime2dUrl(runtimeRelPath: string): string {
  const name = runtimeRelPath.replace(/\\/g, '/').split('/').pop() ?? '';
  return `${ASSET_PREFIX}/2d/runtimes/${encodeURIComponent(name)}`;
}

export function games3dUrl(slug: string, rel: string): string {
  const encoded = rel
    .split('/')
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/');
  return `${ASSET_PREFIX}/3d/games/${encodeURIComponent(slug)}/${encoded}`;
}

export function bundle3dUrl(slug: string, file: string): string {
  return `${ASSET_PREFIX}/3d/bundles/${encodeURIComponent(slug)}/${encodeURIComponent(file)}`;
}

export function legal3dUrl(file: 'LICENSE' | 'THIRD_PARTY_NOTICES.md'): string {
  return `${ASSET_PREFIX}/3d/legal/${encodeURIComponent(file)}`;
}

export function shot3dUrl(slug: string): string {
  return `${ASSET_PREFIX}/3d/shots/${encodeURIComponent(slug)}.png`;
}

/** 2D 模板的 L0 主视觉（素材工坊受控文件；默认 1024 原图，可传 keyart-sm.webp 取 256 小图）。 */
export function keyart2dUrl(slug: string, file: 'keyart.webp' | 'keyart-sm.webp' = 'keyart.webp'): string {
  return `${ASSET_PREFIX}/assetforge/file/2d/${encodeURIComponent(slug)}/${file}`;
}

/** 2D 模板的 L2 装饰底纹（rich 档位，512×512 低对比平铺暗纹；grid 品类无）。 */
export function texture2dUrl(slug: string): string {
  return `${ASSET_PREFIX}/assetforge/file/2d/${encodeURIComponent(slug)}/texture.webp`;
}

/* ---------- 阶段 C / D：制作档案（GameSpec）与素材独立库（Asset Forge） ---------- */

/** 某模板的 GameSpec 制作档案（gamespec/<engine>/<slug>.json）；engine 对扩展产线开放（如 image / music / app）。 */
export function gamespecUrl(engine: string, slug: string): string {
  return `${ASSET_PREFIX}/gamespec/${encodeURIComponent(engine)}/${encodeURIComponent(slug)}.json`;
}

/** 素材独立库总目录（assetforge/catalog.json）。 */
export function assetforgeCatalogUrl(): string {
  return `${ASSET_PREFIX}/assetforge/catalog.json`;
}

/** 素材独立库对外署名总清单（assetforge/ATTRIBUTION.md）。 */
export function assetforgeAttributionUrl(): string {
  return `${ASSET_PREFIX}/assetforge/ATTRIBUTION.md`;
}
