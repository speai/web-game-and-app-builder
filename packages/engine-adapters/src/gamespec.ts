/**
 * 制作档案（GameSpec）与素材独立库（Asset Forge）读取器（浏览器安全）。
 * 档案由 scripts/build-gamespec.mjs / scripts/build-assetforge.mjs 预先生成；这里只读、不推算。
 */
import { assetforgeCatalogUrl, gamespecUrl } from './asset-urls';
import type { AssetCatalog, AssetSource, EngineId, GameSpec } from './types';

export async function fetchGameSpec(engine: EngineId, slug: string, src: AssetSource): Promise<GameSpec | null> {
  try {
    const text = await src.fetchText(gamespecUrl(engine, slug));
    const spec = JSON.parse(text) as GameSpec;
    if (!spec || spec.schemaVersion !== '1.0' || spec.engine !== engine || spec.slug !== slug) return null;
    if (!Array.isArray(spec.nodes) || !Array.isArray(spec.gates)) return null;
    return spec;
  } catch {
    return null;
  }
}

export async function fetchAssetCatalog(src: AssetSource): Promise<AssetCatalog | null> {
  try {
    const text = await src.fetchText(assetforgeCatalogUrl());
    const cat = JSON.parse(text) as AssetCatalog;
    if (!cat || cat.schemaVersion !== '1.0' || !Array.isArray(cat.assets) || !cat.counts) return null;
    return cat;
  } catch {
    return null;
  }
}
