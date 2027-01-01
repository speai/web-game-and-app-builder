/**
 * 2D 引擎适配器：直接复用 engines/2d/apps/studio/src 里已有的纯逻辑
 * （catalog.ts 的模板定义与 toGameConfig、compose.ts 的单文件拼装、pwa.ts 的 PWA 套件、zip.ts 的 ZIP 写入）。
 * 不复制引擎代码；引擎升级后这里自动跟随。
 */
import { SKINS, TEMPLATES, THEME_COLORS, type SkinSpec, type TemplateSpec } from '../../../engines/2d/apps/studio/src/catalog';
import { composeGameHtml, type RuntimeConfig, type SkinLook } from '../../../engines/2d/apps/studio/src/compose';
import { buildPwaZip, renderPwaIconPng } from '../../../engines/2d/apps/studio/src/pwa';
import { assetforgeCatalogUrl, runtime2dUrl } from './asset-urls';
import { fetchGameSpec } from './gamespec';
import { localizeRuntime2d } from './i18n-2d';
import type {
  AssetCatalog,
  AssetMode2d,
  AssetSource,
  CatalogEntry,
  CatalogFile,
  EngineAdapter,
  EngineConfig,
  ExportFormatInfo,
  ExportResult,
  LicenseInfo,
  PwaIconRenderer,
  ValidateResult,
} from './types';

export const LIMITS_2D = {
  name: 20,
  tagline: 32,
  description: 90,
} as const;

const encoder = new TextEncoder();
const runtimeCache = new Map<string, Promise<string>>();

/** 2D 全面 AI 化：从素材独立库（assetforge/catalog.json）读取本模板的 L0 主视觉并转成 data URL。 */
export interface KeyArtAsset {
  id: string;
  keyArt: string;
  attribution: string;
  bytes: Uint8Array;
}
/** L2 装饰底纹：叠在主视觉下的低对比平铺暗纹（rich 档位）。 */
export interface TextureAsset {
  id: string;
  texture: string;
  attribution: string;
  bytes: Uint8Array;
}
/** L1 循环 BGM：复用 3D 已入库曲目（assetforge catalog 里 usedBy 含本 2D 模板的 bgm）。 */
export interface BgmAsset {
  id: string;
  title: string;
  bgm: string;
  attribution: string;
  bytes: Uint8Array;
}
interface LoadedAssets2d {
  mode: AssetMode2d;
  keyArt?: KeyArtAsset;
  texture?: TextureAsset;
  bgm?: BgmAsset;
}
let assetCatalogPromise: Promise<AssetCatalog | null> | null = null;
const assetsCache = new Map<string, Promise<LoadedAssets2d>>();

function bytesToBase64(bytes: Uint8Array): string {
  const B = (globalThis as { Buffer?: { from(b: Uint8Array): { toString(enc: string): string } } }).Buffer;
  if (B) return B.from(bytes).toString('base64');
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}

function loadAssetCatalog(src: AssetSource): Promise<AssetCatalog | null> {
  if (!assetCatalogPromise) {
    assetCatalogPromise = src
      .fetchText(assetforgeCatalogUrl())
      .then((t) => JSON.parse(t) as AssetCatalog)
      .catch(() => null);
  }
  return assetCatalogPromise;
}

async function loadAssets2d(entry: CatalogEntry, mode: AssetMode2d, src: AssetSource): Promise<LoadedAssets2d> {
  if (mode === 'none') return { mode };
  const key = `${entry.slug}:${mode}`;
  let pending = assetsCache.get(key);
  if (!pending) {
    pending = (async (): Promise<LoadedAssets2d> => {
      const cat = await loadAssetCatalog(src);
      const keyAsset = cat?.assets?.find((a) => a.engine === '2d' && a.type === 'keyart' && a.usedBy.includes(`2d:${entry.slug}`));
      if (!keyAsset) return { mode };
      let keyArt: KeyArtAsset | null = null;
      try {
        const url = mode === 'light' ? keyAsset.url.replace(/\/keyart\.webp$/, '/keyart-sm.webp') : keyAsset.url;
        const bytes = await src.fetchBytes(url);
        const valid = mode === 'light' ? bytes.length >= 100 && bytes.length <= 60_000 : bytes.length === keyAsset.bytes;
        if (valid) keyArt = { id: mode === 'light' ? `${keyAsset.id}:sm` : keyAsset.id, keyArt: `data:image/webp;base64,${bytesToBase64(bytes)}`, attribution: keyAsset.attribution, bytes };
      } catch {
        keyArt = null;
      }
      if (!keyArt) return { mode };
      if (mode === 'light') return { mode, keyArt };
      // standard / rich：内联 L1 循环 BGM（跨引擎复用，文件只保留一份）
      // 若该曲目在 Asset Forge 中挂了 loop2d（2D 专属无缝循环母带），运行时优先取母带，并在署名中注明改动。
      let bgm: BgmAsset | undefined;
      const bgmAsset = cat?.assets?.find((a) => a.type === 'bgm' && a.usedBy.includes(`2d:${entry.slug}`));
      if (bgmAsset) {
        try {
          const loop = bgmAsset.loop2d;
          const bytes = await src.fetchBytes(loop ? loop.url : bgmAsset.url);
          if (bytes.length === (loop ? loop.bytes : bgmAsset.bytes)) {
            bgm = {
              id: bgmAsset.id,
              title: loop ? `${bgmAsset.title}（2D 无缝循环母带）` : bgmAsset.title,
              bgm: `data:audio/mpeg;base64,${bytesToBase64(bytes)}`,
              attribution: loop ? `${bgmAsset.attribution} · ${loop.attributionNote}` : bgmAsset.attribution,
              bytes,
            };
          }
        } catch {
          bgm = undefined;
        }
      }
      // rich：再叠加 L2 装饰底纹（若有；grid 等未生成的模板自动退化为 standard 效果）
      let texture: TextureAsset | undefined;
      if (mode === 'rich') {
        const textureAsset = cat?.assets?.find((a) => a.engine === '2d' && a.type === 'texture' && a.usedBy.includes(`2d:${entry.slug}`));
        if (textureAsset) {
          try {
            const bytes = await src.fetchBytes(textureAsset.url);
            if (bytes.length === textureAsset.bytes && bytes.length <= 80_000) {
              texture = { id: textureAsset.id, texture: `data:image/webp;base64,${bytesToBase64(bytes)}`, attribution: textureAsset.attribution, bytes };
            }
          } catch {
            texture = undefined;
          }
        }
      }
      return { mode, keyArt, ...(texture ? { texture } : {}), ...(bgm ? { bgm } : {}) };
    })();
    assetsCache.set(key, pending);
  }
  return pending;
}

function templateOf(entry: CatalogEntry): TemplateSpec {
  const t = TEMPLATES.find((x) => x.id === entry.slug);
  if (!t) throw new RangeError(`未知的 2D 模板：${entry.slug}`);
  return t;
}

function skinOf(themeId: string): SkinSpec {
  return SKINS.find((s) => s.id === themeId) ?? (SKINS[0] as SkinSpec);
}

function lookOf(themeId: string): SkinLook {
  const s = skinOf(themeId);
  return { bg: s.bg, accent: s.accent, ink: s.ink, dark: s.dark };
}

/** 品牌 id：进入存档前缀 games:<id>，同一模板不同名称互不串档；纯 ASCII，确定性可复现。 */
export function brandIdFor2d(slug: string, name: string): string {
  const ascii = name
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 18);
  let hash = 0x811c9dc5;
  for (const ch of name) {
    hash ^= ch.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const base = (ascii || slug).slice(0, 24).replace(/-+$/g, '');
  const safeBase = /^[a-z]/.test(base) ? base : `g-${base}`;
  return `sf-${safeBase}-${hash.toString(16).padStart(8, '0').slice(0, 6)}`;
}

function answersOf(entry: CatalogEntry, config: EngineConfig): Record<string, string> {
  const answers: Record<string, string> = {};
  for (const opt of entry.options) {
    const raw = config.options[opt.key];
    answers[opt.key] = String(raw ?? opt.default);
  }
  return answers;
}

export function toRuntimeConfig2d(
  entry: CatalogEntry,
  config: EngineConfig,
  keyArt?: KeyArtAsset | null,
  bgm?: BgmAsset | null,
  mode?: AssetMode2d,
  texture?: TextureAsset | null,
): RuntimeConfig {
  const t = templateOf(entry);
  const description = (config.description ?? '').trim();
  const assetMode = mode ?? config.assetMode ?? 'standard';
  const attribution = [keyArt?.attribution, texture?.attribution, bgm?.attribution].filter(Boolean).join('；');
  const assets = assetMode === 'none' || (!keyArt && !bgm && !texture)
    ? undefined
    : {
        mode: assetMode,
        ...(keyArt ? { keyArt: keyArt.keyArt } : {}),
        ...(texture ? { texture: texture.texture } : {}),
        ...(bgm ? { bgm: bgm.bgm, bgmTitle: bgm.title, bgmAttribution: bgm.attribution } : {}),
        ...(attribution ? { attribution } : {}),
      };
  return {
    brand: {
      id: brandIdFor2d(entry.slug, config.name.trim()),
      name: config.name.trim(),
      tagline: config.tagline.trim(),
      description,
      defaultTheme: skinOf(config.theme).id,
      themeColors: { ...THEME_COLORS },
      storagePrefix: 'games:',
    },
    ...(config.lang === 'en' ? { htmlLang: 'en' as const } : {}),
    game: t.toGameConfig(answersOf(entry, config)),
    ...(assets ? { assets } : {}),
  };
}

async function runtimeOf(entry: CatalogEntry, src: AssetSource): Promise<string> {
  const key = `${entry.slug}:${entry.runtime ?? ''}`;
  let pending = runtimeCache.get(key);
  if (!pending) {
    if (!entry.runtime) throw new Error(`2D 模板 ${entry.slug} 缺少 runtime 字段`);
    pending = src.fetchText(runtime2dUrl(entry.runtime));
    runtimeCache.set(key, pending);
    pending.catch(() => runtimeCache.delete(key));
  }
  return pending;
}

/** 单测 / Node 环境刷新缓存用。 */
export function clearRuntimeCache2d(): void {
  runtimeCache.clear();
  assetCatalogPromise = null;
  assetsCache.clear();
}

const defaultIconRenderer: PwaIconRenderer = {
  render: (glyph, look, size) => renderPwaIconPng(glyph, look, size),
};

export function createAdapter2d(catalog: CatalogFile): EngineAdapter {
  const entries = catalog.entries.filter((e) => e.engine === '2d');
  const byId = new Map(entries.map((e) => [e.id, e]));
  const adapter: EngineAdapter = {
    id: '2d',
    label: '2D 引擎',

    listTemplates(): CatalogEntry[] {
      return entries;
    },

    getTemplate(entryId: string): CatalogEntry | undefined {
      return byId.get(entryId);
    },

    getDefaultConfig(entry: CatalogEntry): EngineConfig {
      const t = templateOf(entry);
      const options: Record<string, string> = {};
      for (const opt of entry.options) options[opt.key] = String(opt.default);
      return {
        engine: '2d',
        slug: entry.slug,
        name: t.defName,
        tagline: t.defTagline,
        description: t.defDescription,
        theme: 'cream',
        options,
        assetMode: 'standard',
      };
    },

    validateConfig(entry: CatalogEntry, config: EngineConfig): ValidateResult {
      const errors: ValidateResult['errors'] = [];
      const warnings: ValidateResult['warnings'] = [];
      const name = config.name.trim();
      if (!name) errors.push({ path: 'name', message: '游戏名称不能为空' });
      else if (Array.from(name).length > LIMITS_2D.name) errors.push({ path: 'name', message: `游戏名称最多 ${LIMITS_2D.name} 个字` });
      if (name && /[\u0000-\u001f\u007f]/.test(name)) errors.push({ path: 'name', message: '游戏名称不能包含控制字符' });
      const tagline = config.tagline.trim();
      if (Array.from(tagline).length > LIMITS_2D.tagline) errors.push({ path: 'tagline', message: `标语最多 ${LIMITS_2D.tagline} 个字` });
      if (!tagline) warnings.push({ path: 'tagline', message: '标语为空' });
      const desc = (config.description ?? '').trim();
      if (Array.from(desc).length > LIMITS_2D.description) errors.push({ path: 'description', message: `简介最多 ${LIMITS_2D.description} 个字` });
      if (!SKINS.some((s) => s.id === config.theme)) errors.push({ path: 'theme', message: `未知皮肤：${config.theme}` });
      if (config.assetMode !== undefined && !['standard', 'rich', 'light', 'none'].includes(config.assetMode)) {
        errors.push({ path: 'assetMode', message: `未知素材档位：${String(config.assetMode)}` });
      }
      for (const opt of entry.options) {
        const value = String(config.options[opt.key] ?? '');
        if (!opt.choices?.some((c) => String(c.value) === value)) {
          errors.push({ path: `options.${opt.key}`, message: `${opt.label} 取值不合法：${value}` });
        }
      }
      return { ok: errors.length === 0, errors, warnings };
    },

    async buildPreview(entry, config, src) {
      const runtime = localizeRuntime2d(await runtimeOf(entry, src), config.lang);
      const loaded = await loadAssets2d(entry, config.assetMode ?? 'standard', src);
      const html = composeGameHtml(toRuntimeConfig2d(entry, config, loaded.keyArt, loaded.bgm, loaded.mode, loaded.texture), runtime, lookOf(config.theme));
      return { kind: 'srcdoc', html, note: '2D 单文件 HTML（srcdoc 实时预览，与导出成品同源）' };
    },

    exportFormats(): ExportFormatInfo[] {
      return [
        { form: 'single', label: '单文件 HTML', ext: 'html' },
        { form: 'pwa', label: 'PWA 安装套件 ZIP', ext: 'zip' },
      ];
    },

    async exportSingle(entry, config, src): Promise<ExportResult> {
      const runtime = localizeRuntime2d(await runtimeOf(entry, src), config.lang);
      const loaded = await loadAssets2d(entry, config.assetMode ?? 'standard', src);
      const cfg = toRuntimeConfig2d(entry, config, loaded.keyArt, loaded.bgm, loaded.mode, loaded.texture);
      const html = composeGameHtml(cfg, runtime, lookOf(config.theme));
      const bytes = encoder.encode(html);
      return {
        files: [{ filename: `${cfg.brand.id}.html`, bytes, mime: 'text/html;charset=utf-8' }],
        totalBytes: bytes.byteLength,
        tier: 'n/a',
        budgetNote: '2D 单文件体积随素材档位（standard = L0 主视觉 + L1 BGM；rich = 再加 L2 底纹；light = 256 小图；none = 纯程序化；BGM 只内联一份；逐模板实测见 docs/probes/2d-export-probe.json）；体积主要由 runtime 约 631 KB 与 BGM 决定，暂无硬性单文件上限',
      };
    },

    async exportZip(entry, config, src, form, icons): Promise<ExportResult> {
      if (form !== 'pwa') throw new Error('2D 引擎只支持 PWA 套件 ZIP（不支持静态站点包）');
      const runtime = localizeRuntime2d(await runtimeOf(entry, src), config.lang);
      const loaded = await loadAssets2d(entry, config.assetMode ?? 'standard', src);
      const cfg = toRuntimeConfig2d(entry, config, loaded.keyArt, loaded.bgm, loaded.mode, loaded.texture);
      const look = lookOf(config.theme);
      const glyph = Array.from(config.name.trim())[0] ?? 'G';
      const renderer = icons ?? defaultIconRenderer;
      const iconList = [];
      for (const size of [192, 512]) {
        iconList.push({ size, png: await renderer.render(glyph, { accent: look.accent, ink: look.ink }, size) });
      }
      // P3：PWA 套件把素材放 assets/ 原样分发（不再 base64 内联膨胀），并写入 sw.js 预缓存与 README 署名。
      const extraFiles: { name: string; data: Uint8Array }[] = [];
      if (cfg.assets) {
        if (loaded.keyArt) {
          extraFiles.push({ name: 'assets/keyart.webp', data: loaded.keyArt.bytes });
          cfg.assets.keyArt = 'assets/keyart.webp';
        }
        if (loaded.texture) {
          extraFiles.push({ name: 'assets/texture.webp', data: loaded.texture.bytes });
          cfg.assets.texture = 'assets/texture.webp';
        }
        if (loaded.bgm) {
          extraFiles.push({ name: 'assets/bgm.mp3', data: loaded.bgm.bytes });
          cfg.assets.bgm = 'assets/bgm.mp3';
        }
      }
      const zip = buildPwaZip(cfg, runtime, look, iconList, new Date(Date.UTC(2026, 0, 1)), {
        externalAssets: extraFiles.length > 0,
        extraFiles,
        attribution: cfg.assets?.attribution,
      });
      return {
        files: [{ filename: `${cfg.brand.id}-pwa.zip`, bytes: zip, mime: 'application/zip' }],
        totalBytes: zip.byteLength,
        tier: 'n/a',
        budgetNote: 'PWA 套件 = index.html + manifest + sw.js + 192/512 图标 + assets/（主视觉 / 底纹 / BGM 原样外置并写入 SW 预缓存）+ README（含素材署名）',
      };
    },

    getLicenseInfo(): LicenseInfo {
      return {
        code: 'MIT',
        assets: '玩法元素与音效为程序化原创（CC0-1.0）；L0 主视觉与 L2 装饰底纹为 AI 生成（Z-Image-Turbo，Apache-2.0，对外 CC BY 4.0）；L1 循环 BGM 跨引擎复用 3D 已入库曲目（AI 生成 ACE-Step 1.5 XL Turbo，MIT，对外 CC BY 4.0；或程序化原创 CC0-1.0）；均独立入库 assetforge；单文件导出内联署名，PWA 套件外置 assets/ 并在 README 与 HTML 注释中署名',
        models: [
          'z_image_turbo_int8_convrot.safetensors',
          'qwen_3_4b.safetensors',
          'ae.safetensors',
          'acestep_v1.5_xl_turbo_bf16.safetensors',
          'ace_1.5_vae.safetensors',
          'qwen_0.6b_ace15.safetensors',
          'qwen_4b_ace15.safetensors',
        ],
      };
    },

    getPipeline(entry, src) {
      return fetchGameSpec('2d', entry.slug, src);
    },
  };
  return adapter;
}
