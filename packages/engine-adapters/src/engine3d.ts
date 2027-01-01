/**
 * 3D 引擎适配器：复用 engines/3d/packages/studio-core（已构建产物 dist/index.js）——
 * 配置契约（createDefaultConfig / normalizeConfig / validateConfig / encodeConfigHash / exportFileBase）
 * 与导出内核（buildSingleHtmlFromBundle / buildZipExport / EXPORT_LIMITS / sizeTier）。
 * 预览与导出都走 3D Studio 同一套本地静态产物：apps/<slug>/dist 与 .studio-bundles/<slug>。
 */
import {
  EXPORT_LIMITS,
  MAX_BRAND_NAME,
  MAX_BRAND_SUBTITLE,
  buildSingleHtmlFromBundle,
  buildZipExport,
  createDefaultConfig,
  encodeConfigHash,
  exportFileBase,
  normalizeConfig,
  sizeTier,
  validateConfig as validate3dConfig,
  type ExportOptions,
  type GameConfig,
  type TemplateBundle,
  type TemplateSlug,
} from '../../../engines/3d/packages/studio-core/dist/index.js';
import { bundle3dUrl, games3dUrl, legal3dUrl, shot3dUrl } from './asset-urls';
import { fetchGameSpec } from './gamespec';
import type {
  AssetSource,
  CatalogEntry,
  CatalogFile,
  EngineAdapter,
  EngineConfig,
  ExportFormatInfo,
  ExportResult,
  LicenseInfo,
  PreviewOptions,
  ValidateResult,
} from './types';

export const BUNDLE_VERSION_FALLBACK = '1.1.0';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const bundleCache = new Map<string, Promise<TemplateBundle>>();

/** 单测 / 刷新缓存用。 */
export function clearBundleCache3d(): void {
  bundleCache.clear();
}

function slugOf(entry: CatalogEntry): TemplateSlug {
  return entry.slug as TemplateSlug;
}

/** 把工作台统一配置翻成 3D 原生 GameConfig（非法值由 normalizeConfig 回退默认）。 */
export function toGameConfig3d(entry: CatalogEntry, config: EngineConfig): GameConfig {
  const slug = slugOf(entry);
  const base = createDefaultConfig(slug);
  return normalizeConfig({
    schema: 1,
    template: slug,
    brand: {
      name: config.name.trim() || base.brand.name,
      subtitle: config.tagline.trim() || base.brand.subtitle,
    },
    theme: config.theme,
    stylePack: config.stylePack ?? base.stylePack,
    accent: config.accent ?? base.accent,
    options: { ...config.options },
  });
}

interface BundleManifestLite {
  version?: string;
  distFiles?: Array<{ path: string; bytes?: number }>;
}

function loadBundle3d(slug: string, src: AssetSource): Promise<TemplateBundle> {
  let pending = bundleCache.get(slug);
  if (!pending) {
    pending = (async (): Promise<TemplateBundle> => {
      const manifest = JSON.parse(await src.fetchText(bundle3dUrl(slug, 'manifest.json'))) as BundleManifestLite;
      const [js, css] = await Promise.all([src.fetchText(bundle3dUrl(slug, 'app.js')), src.fetchText(bundle3dUrl(slug, 'app.css'))]);
      const list = manifest.distFiles ?? [];
      const files: Array<{ path: string; data: Uint8Array }> = [];
      const batch = 10;
      for (let i = 0; i < list.length; i += batch) {
        const slice = list.slice(i, i + batch);
        const loaded = await Promise.all(
          slice.map(async (f) => ({ path: f.path, data: await src.fetchBytes(games3dUrl(slug, f.path)) })),
        );
        files.push(...loaded);
      }
      const indexFile = files.find((f) => f.path === 'index.html');
      if (!indexFile) throw new Error(`bundle ${slug} 缺少 index.html`);
      return {
        slug: slug as TemplateSlug,
        version: manifest.version || BUNDLE_VERSION_FALLBACK,
        html: decoder.decode(indexFile.data),
        js,
        css,
        files,
      };
    })();
    bundleCache.set(slug, pending);
    pending.catch(() => bundleCache.delete(slug));
  }
  return pending;
}

async function loadLegal3d(src: AssetSource): Promise<{ license: string; notices: string } | undefined> {
  try {
    const [license, notices] = await Promise.all([src.fetchText(legal3dUrl('LICENSE')), src.fetchText(legal3dUrl('THIRD_PARTY_NOTICES.md'))]);
    return { license, notices };
  } catch {
    return undefined;
  }
}

export function createAdapter3d(catalog: CatalogFile): EngineAdapter {
  const entries = catalog.entries.filter((e) => e.engine === '3d');
  const byId = new Map(entries.map((e) => [e.id, e]));
  const adapter: EngineAdapter = {
    id: '3d',
    label: '3D 引擎',

    listTemplates: () => entries,
    getTemplate: (entryId) => byId.get(entryId),

    getDefaultConfig(entry: CatalogEntry): EngineConfig {
      const c = createDefaultConfig(slugOf(entry));
      return {
        engine: '3d',
        slug: entry.slug,
        name: c.brand.name,
        tagline: c.brand.subtitle,
        theme: c.theme,
        accent: c.accent,
        stylePack: c.stylePack,
        options: { ...c.options },
      };
    },

    validateConfig(entry: CatalogEntry, config: EngineConfig): ValidateResult {
      const raw = {
        schema: 1,
        template: slugOf(entry),
        brand: { name: config.name, subtitle: config.tagline },
        theme: config.theme,
        stylePack: config.stylePack,
        accent: config.accent,
        options: config.options,
      };
      const res = validate3dConfig(raw);
      const errors = res.errors.map((e) => ({ path: e.path, message: e.message }));
      const warnings = res.warnings.map((e) => ({ path: e.path, message: e.message }));
      // 名称 / 副标题长度以 3D 自身限制为准（与 studio-core 常量保持一致）
      if (Array.from(config.name.trim()).length > MAX_BRAND_NAME && !errors.some((e) => e.path === 'brand.name')) {
        errors.push({ path: 'name', message: `游戏名称最多 ${MAX_BRAND_NAME} 个字` });
      }
      if (Array.from(config.tagline.trim()).length > MAX_BRAND_SUBTITLE && !errors.some((e) => e.path === 'brand.subtitle')) {
        errors.push({ path: 'tagline', message: `副标题最多 ${MAX_BRAND_SUBTITLE} 个字` });
      }
      return { ok: errors.length === 0, errors, warnings };
    },

    async buildPreview(entry: CatalogEntry, config: EngineConfig, _src: AssetSource, opts?: PreviewOptions): Promise<{ kind: 'url'; url: string; note: string }> {
      const cfg = toGameConfig3d(entry, config);
      const stamp = opts?.stamp ?? Date.now();
      const url = `${games3dUrl(entry.slug, 'index.html')}?preview=1&nosw=1&governor=0&stamp=${stamp}#c=${encodeConfigHash(cfg)}`;
      return { kind: 'url', url, note: '3D 旗舰 dist（iframe 实时预览，配置经 #c= 注入白标运行时）' };
    },

    exportFormats(): ExportFormatInfo[] {
      return [
        { form: 'single', label: '单文件 HTML', ext: 'html' },
        { form: 'pwa', label: 'PWA 套件 ZIP', ext: 'zip' },
        { form: 'static', label: '静态站点 ZIP', ext: 'zip' },
      ];
    },

    async exportSingle(entry, config, src): Promise<ExportResult> {
      const cfg = toGameConfig3d(entry, config);
      const bundle = await loadBundle3d(cfg.template, src);
      const opts: ExportOptions = {
        version: bundle.version || BUNDLE_VERSION_FALLBACK,
        exportedAt: new Date().toISOString(),
        legal: await loadLegal3d(src),
      };
      const res = await buildSingleHtmlFromBundle(bundle, cfg, opts);
      if (res.bytes > EXPORT_LIMITS.singleHardBytes) {
        throw new Error(`单文件 ${(res.bytes / 1024 / 1024).toFixed(2)} MB 超出 ${EXPORT_LIMITS.singleHardBytes / 1024 / 1024} MB 硬上限，请改用 ZIP 套件导出`);
      }
      const bytes = encoder.encode(res.html);
      return {
        files: [{ filename: `${exportFileBase(cfg)}-${cfg.template}-single.html`, bytes, mime: 'text/html;charset=utf-8' }],
        totalBytes: res.bytes,
        tier: sizeTier(res.bytes, EXPORT_LIMITS.singleSoftBytes, EXPORT_LIMITS.singleHardBytes),
        budgetNote: '3D 单文件预算：soft 15 MB / hard 20 MB',
        notes: [`内联资产 ${res.stats.embeddedFiles} 个（gzip 压缩 ${res.stats.gzipFiles} 个）`],
      };
    },

    async exportZip(entry, config, src, form): Promise<ExportResult> {
      const cfg = toGameConfig3d(entry, config);
      const bundle = await loadBundle3d(cfg.template, src);
      const opts: ExportOptions = {
        version: bundle.version || BUNDLE_VERSION_FALLBACK,
        exportedAt: new Date().toISOString(),
        legal: await loadLegal3d(src),
      };
      const res = await buildZipExport(bundle, cfg, form, opts);
      const bytes = res.zip.bytes;
      return {
        files: [{ filename: `${exportFileBase(cfg)}-${form}.zip`, bytes, mime: 'application/zip' }],
        totalBytes: bytes.byteLength,
        tier: sizeTier(bytes.byteLength, EXPORT_LIMITS.zipSoftBytes, EXPORT_LIMITS.zipHardBytes),
        budgetNote: '3D zip 预算：soft 13 MB / hard 16 MB',
        notes: [`打包 ${res.files.length} 个文件`],
      };
    },

    getLicenseInfo(entry: CatalogEntry): LicenseInfo {
      const lic = entry.license;
      if (lic) return { code: lic.code, assets: lic.assets, models: [...lic.models] };
      return { code: 'MIT', assets: '原创资产（详见 3D docs/assets-ledger.csv）', models: [] };
    },

    getPipeline(entry, src) {
      return fetchGameSpec('3d', entry.slug, src);
    },
  };
  return adapter;
}

export { shot3dUrl };
