/**
 * SpecForge 引擎适配层入口（浏览器安全：不引入 node:* 模块）。
 * Node 侧资源解析见 asset-paths.ts / source-node.ts（单独 import，不进浏览器包）。
 */
import { createAdapter2d } from './engine2d';
import { createAdapter3d } from './engine3d';
import { createAdapterWeb } from './engineweb';
import { AdapterRegistry, createAdapterRegistry } from './registry';
import type { CatalogFile, CoreEngineId, EngineAdapter, EngineId } from './types';

export * from './types';
export * from './asset-urls';
export { AdapterRegistry, createAdapterRegistry, type EngineRegistration } from './registry';
export { createAdapter2d, brandIdFor2d, toRuntimeConfig2d, LIMITS_2D, clearRuntimeCache2d, type KeyArtAsset, type TextureAsset, type BgmAsset } from './engine2d';
export { createAdapter3d, toGameConfig3d, clearBundleCache3d } from './engine3d';
export { createAdapterWeb, webAppId, toWebAppConfig, manifestOfEntry, LIMITS_WEB, WEB_CAPABILITIES, WEB_THEMES, webCapabilityLabel, type WebAppConfig, type WebManifest } from './engineweb';
export { fetchGameSpec, fetchAssetCatalog } from './gamespec';

/**
 * 按统一目录创建引擎适配器表。
 * 内置 2D / 3D；后续新增产线（图片 / 音乐 / 视频 / 应用生成器等）实现 EngineAdapter 后通过 `extraAdapters` 传入即可按 id 寻址，
 * 也可在工作台 / 宿主里使用 `createAdapterRegistry(catalog, extra)` 获得带 require / list 的注册表。
 */
export function createAdapters(catalog: CatalogFile, extraAdapters: EngineAdapter[] = []): Record<EngineId, EngineAdapter> {
  const registry = createAdapterRegistry(builtinRegistrations(catalog));
  for (const adapter of extraAdapters) registry.register(adapter);
  const out: Record<EngineId, EngineAdapter> = {};
  for (const [id, reg] of registry.entries()) out[id] = reg.adapter;
  return out;
}

/** 返回带注册 / 查询能力的完整注册表（内置 2D / 3D + 可选扩展产线）。 */
export function createFullAdapterRegistry(catalog: CatalogFile, extraAdapters: EngineAdapter[] = []): AdapterRegistry {
  const registry = createAdapterRegistry(builtinRegistrations(catalog));
  for (const adapter of extraAdapters) registry.register(adapter);
  return registry;
}

function builtinRegistrations(catalog: CatalogFile): Array<{ adapter: EngineAdapter; meta?: Record<string, unknown> }> {
  const cores: CoreEngineId[] = ['2d', '3d', 'web'];
  return cores.map((id) => ({
    adapter: id === '2d' ? createAdapter2d(catalog) : id === '3d' ? createAdapter3d(catalog) : createAdapterWeb(catalog),
    meta: catalog.engines[id],
  }));
}
