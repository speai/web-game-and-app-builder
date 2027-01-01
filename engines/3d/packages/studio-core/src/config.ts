// GameConfig：Studio 与四款旗舰运行时共用的生成配置。
// 纯函数：规范化（容错）、校验（严格）、JSON 序列化、分享链接编解码（UTF-8 URL 安全 base64url）。

import { fnv1a32 } from './digest.js';
import { normalizeHex } from './color.js';
import { isStylePackKey, isThemeKey, type StylePackKey, type ThemeKey } from './theme.js';
import {
  defaultOptionsFor,
  getTemplate,
  isTemplateSlug,
  type OptionValue,
  type TemplateSlug,
} from './templates.js';

export const CONFIG_SCHEMA = 1 as const;
export const MAX_BRAND_NAME = 20;
export const MAX_BRAND_SUBTITLE = 40;
export const GENERATOR_NAME = '3d-game-generator studio';

/** 素材库自选结果（1.2.0-β/rc）：资产 id 形如 3d:<app>:<assetId>，由 assets-src/library/catalog.json 索引。缺省即跟随模板默认。 */
export interface SelectedAssets {
  /** 替换模板默认 BGM（任选素材库曲目覆盖模板默认配乐）；null / 缺省 = 跟随默认 */
  bgm?: string | null;
  /** 替换 PWA 四件套应用图标（素材库 20 套之一，id 取该套 icon-512）；null / 缺省 = 跟随模板原生（自定义上传图标优先） */
  icon?: string | null;
  /** 替换横 / 竖启动屏（素材库 20 对之一，id 取该对 splash-landscape）；null / 缺省 = 跟随模板原生启动屏 */
  splash?: string | null;
  /** 片头视频素材 id（素材库 20 条片头之一：3d:<app>:intro 轻量 / 3d:<app>:intro-master 高清母版；null / 缺省 = 不播放片头，直接进入引擎开场） */
  intro?: string | null;
  /** 片尾视频素材 id（3d:<app>:outro；结算弹窗出现时自动播放 3 秒致谢片尾，可跳过 / 减少动态效果时跳过） */
  outro?: string | null;
  /** 开局转场视频素材 id（3d:<app>:transition；从菜单进入对局时叠加 2–3 秒轻量转场，不拦截输入） */
  transition?: string | null;
  /** 主题底纹素材 id（3d:<app>:tex-* 精选 20 张非法线彩色底纹；用于开场 / 片尾 / 弹窗背板） */
  themeTexture?: string | null;
  /** 3D 收藏摆件素材 id（3d:<app>:<model> 精选 20 件；导出附渲染徽章与 GLB） */
  model?: string | null;
}

export const ASSET_ID_PATTERN = /^3d:[a-z0-9][a-z0-9-]*:[a-z0-9][a-z0-9._-]*$/;

export interface GameConfig {
  schema: typeof CONFIG_SCHEMA;
  template: TemplateSlug;
  brand: { name: string; subtitle: string };
  theme: ThemeKey;
  stylePack: StylePackKey;
  accent: string;
  options: Record<string, OptionValue>;
  /** 素材库自选（可选）：仅保存被选中的素材 id，导出时据此打包对应文件 */
  assets?: SelectedAssets;
  /** 发布形态开关（static 站点包关闭 SW 注册；分享链接不携带） */
  publish?: { sw: boolean };
  generator?: { name: string; version: string; exportedAt?: string };
}

export interface ConfigIssue {
  path: string;
  message: string;
}

export interface ConfigValidation {
  ok: boolean;
  errors: ConfigIssue[];
  warnings: ConfigIssue[];
}

function stripControl(input: string): string {
  return input.replace(/[\u0000-\u001f\u007f]/g, '').trim();
}

/** 按字符（码点）截断，避免把 emoji / 代理对切成半个。 */
function sliceChars(input: string, max: number): string {
  const chars = Array.from(input);
  return chars.length <= max ? input : chars.slice(0, max).join('');
}

function cleanName(input: unknown, fallback: string): string {
  if (typeof input !== 'string') return fallback;
  const s = sliceChars(stripControl(input).replace(/\s+/g, ' '), MAX_BRAND_NAME);
  return s || fallback;
}

function cleanSubtitle(input: unknown, fallback: string): string {
  if (typeof input !== 'string') return fallback;
  const s = sliceChars(stripControl(input).replace(/\s+/g, ' '), MAX_BRAND_SUBTITLE);
  return s || fallback;
}

function cleanOptions(slug: TemplateSlug, input: unknown): Record<string, OptionValue> {
  const template = getTemplate(slug)!;
  const defaults = defaultOptionsFor(slug);
  const raw = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const out: Record<string, OptionValue> = {};
  for (const opt of template.options) {
    const v = raw[opt.key];
    if (opt.kind === 'toggle') {
      out[opt.key] = typeof v === 'boolean' ? v : (opt.default as boolean);
    } else if (typeof v === 'number' && opt.options.some((c) => c.value === v)) {
      out[opt.key] = v;
    } else if (typeof v === 'string' && opt.options.some((c) => c.value === v)) {
      out[opt.key] = v;
    } else {
      out[opt.key] = defaults[opt.key]!;
    }
  }
  return out;
}

const ASSET_KEYS = ['bgm', 'icon', 'splash', 'intro', 'outro', 'transition', 'themeTexture', 'model'] as const;

function cleanAssets(input: unknown): SelectedAssets | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const raw = input as Record<string, unknown>;
  const out: SelectedAssets = {};
  for (const key of ASSET_KEYS) {
    const v = raw[key];
    if (v === null) out[key] = null;
    else if (typeof v === 'string' && ASSET_ID_PATTERN.test(v)) out[key] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function createDefaultConfig(slug: TemplateSlug): GameConfig {
  const t = getTemplate(slug);
  if (!t) throw new RangeError(`unknown template: ${slug}`);
  return {
    schema: CONFIG_SCHEMA,
    template: slug,
    brand: { ...t.defaultBrand },
    theme: t.defaultTheme,
    stylePack: t.defaultStylePack,
    accent: t.accent,
    options: defaultOptionsFor(slug),
  };
}

/** 容错规范化：任何字段缺失 / 非法都回退默认值；未知模板抛 RangeError（调用方可用 tryNormalizeConfig）。 */
export function normalizeConfig(raw: unknown): GameConfig {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const slugRaw = r.template ?? r.t;
  if (!isTemplateSlug(slugRaw)) throw new RangeError(`unknown template: ${String(slugRaw)}`);
  const template = getTemplate(slugRaw)!;
  const brandRaw = r.brand && typeof r.brand === 'object' ? (r.brand as Record<string, unknown>) : {};
  const brand = {
    name: cleanName(brandRaw.name ?? brandRaw.n, template.defaultBrand.name),
    subtitle: cleanSubtitle(brandRaw.subtitle ?? brandRaw.s, template.defaultBrand.subtitle),
  };
  const theme = isThemeKey(r.theme ?? r.th) ? ((r.theme ?? r.th) as ThemeKey) : template.defaultTheme;
  const stylePack = isStylePackKey(r.stylePack ?? r.sp) ? ((r.stylePack ?? r.sp) as StylePackKey) : template.defaultStylePack;
  const accent = normalizeHex(r.accent ?? r.a) ?? template.accent;
  const options = cleanOptions(template.slug, r.options ?? r.o);
  const cfg: GameConfig = {
    schema: CONFIG_SCHEMA,
    template: template.slug,
    brand,
    theme,
    stylePack,
    accent,
    options,
  };
  const pub = r.publish && typeof r.publish === 'object' ? (r.publish as Record<string, unknown>) : null;
  if (pub && typeof pub.sw === 'boolean') cfg.publish = { sw: pub.sw };
  const assets = cleanAssets(r.assets);
  if (assets) cfg.assets = assets;
  const gen = r.generator && typeof r.generator === 'object' ? (r.generator as Record<string, unknown>) : null;
  if (gen && typeof gen.name === 'string' && typeof gen.version === 'string') {
    cfg.generator = { name: gen.name, version: gen.version };
    if (typeof gen.exportedAt === 'string') cfg.generator.exportedAt = gen.exportedAt;
  }
  return cfg;
}

export function tryNormalizeConfig(raw: unknown): GameConfig | null {
  try {
    return normalizeConfig(raw);
  } catch {
    return null;
  }
}

/** 严格校验（给 Studio 表单 / 导出前置 / 单测用）。 */
export function validateConfig(raw: unknown): ConfigValidation {
  const errors: ConfigIssue[] = [];
  const warnings: ConfigIssue[] = [];
  if (!raw || typeof raw !== 'object') {
    return { ok: false, errors: [{ path: '', message: '配置必须是对象' }], warnings };
  }
  const r = raw as Record<string, unknown>;
  if (!isTemplateSlug(r.template)) {
    errors.push({ path: 'template', message: `未知模板：${String(r.template)}` });
    return { ok: false, errors, warnings };
  }
  const template = getTemplate(r.template)!;
  if (r.schema !== CONFIG_SCHEMA) errors.push({ path: 'schema', message: `schema 必须为 ${CONFIG_SCHEMA}` });
  const brand = r.brand as Record<string, unknown> | undefined;
  if (!brand || typeof brand !== 'object') {
    errors.push({ path: 'brand', message: '缺少品牌信息' });
  } else {
    const name = typeof brand.name === 'string' ? brand.name.trim() : '';
    if (!name) errors.push({ path: 'brand.name', message: '游戏名称不能为空' });
    else if (Array.from(name).length > MAX_BRAND_NAME) errors.push({ path: 'brand.name', message: `游戏名称最多 ${MAX_BRAND_NAME} 个字` });
    if (name && /[\u0000-\u001f\u007f]/.test(name)) errors.push({ path: 'brand.name', message: '游戏名称不能包含控制字符' });
    const subtitle = brand.subtitle;
    if (typeof subtitle !== 'string') errors.push({ path: 'brand.subtitle', message: '缺少副标题' });
    else if (Array.from(subtitle.trim()).length > MAX_BRAND_SUBTITLE) errors.push({ path: 'brand.subtitle', message: `副标题最多 ${MAX_BRAND_SUBTITLE} 个字` });
    else if (!subtitle.trim()) warnings.push({ path: 'brand.subtitle', message: '副标题为空，将使用模板默认副标题' });
  }
  if (!isThemeKey(r.theme)) errors.push({ path: 'theme', message: `未知主题：${String(r.theme)}` });
  if (!isStylePackKey(r.stylePack)) errors.push({ path: 'stylePack', message: `未知调色预设：${String(r.stylePack)}` });
  if (!normalizeHex(r.accent)) errors.push({ path: 'accent', message: '主色必须是 #rrggbb 或 #rgb' });
  const options = r.options;
  if (!options || typeof options !== 'object') {
    errors.push({ path: 'options', message: '缺少玩法参数' });
  } else {
    const o = options as Record<string, unknown>;
    for (const opt of template.options) {
      const v = o[opt.key];
      if (opt.kind === 'toggle') {
        if (typeof v !== 'boolean') errors.push({ path: `options.${opt.key}`, message: `${opt.label} 必须是布尔值` });
      } else if (!opt.options.some((c) => c.value === v)) {
        errors.push({ path: `options.${opt.key}`, message: `${opt.label} 取值不合法：${String(v)}` });
      }
    }
  }
  if (r.assets !== undefined) {
    if (!r.assets || typeof r.assets !== 'object' || Array.isArray(r.assets)) {
      errors.push({ path: 'assets', message: 'assets 必须是对象（{ bgm?, icon?, splash?, intro?, outro?, transition?, themeTexture?, model? }）' });
    } else {
      const a = r.assets as Record<string, unknown>;
      for (const key of ASSET_KEYS) {
        const v = a[key];
        if (v === undefined || v === null) continue;
        if (typeof v !== 'string' || !ASSET_ID_PATTERN.test(v)) errors.push({ path: `assets.${key}`, message: `素材 id 不合法：${String(v)}（应形如 3d:<app>:<assetId>）` });
      }
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}

/** 导出用完整 JSON（带 generator / exportedAt）。 */
export function serializeConfig(config: GameConfig, opts: { version: string; exportedAt?: string }): string {
  const full: GameConfig = {
    ...normalizeConfig(config),
    generator: { name: GENERATOR_NAME, version: opts.version, ...(opts.exportedAt ? { exportedAt: opts.exportedAt } : {}) },
  };
  return `${JSON.stringify(full, null, 2)}\n`;
}

/** 解析任意来源的配置 JSON（模板内的 game.config.json / 分享文件）。失败返回 null。 */
export function parseConfigJson(text: string): GameConfig | null {
  try {
    return tryNormalizeConfig(JSON.parse(text));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// 分享链接 / 预览 hash 编解码：compact 结构 → UTF-8 JSON → base64url
// ---------------------------------------------------------------------------

interface CompactConfig {
  v: 1;
  t: TemplateSlug;
  b: [string, string];
  th: ThemeKey;
  sp: StylePackKey;
  a: string;
  o: Record<string, OptionValue>;
  /** 素材库自选（仅当非空时出现，保持旧链接兼容） */
  as?: SelectedAssets;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=');
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

export function encodeConfigHash(config: GameConfig): string {
  const c = normalizeConfig(config);
  const compact: CompactConfig = {
    v: 1,
    t: c.template,
    b: [c.brand.name, c.brand.subtitle],
    th: c.theme,
    sp: c.stylePack,
    a: c.accent,
    o: c.options,
    ...(c.assets ? { as: c.assets } : {}),
  };
  return bytesToBase64Url(new TextEncoder().encode(JSON.stringify(compact)));
}

/** 接受完整 hash（#c=...）、`c=...` 或纯 base64url。非法输入返回 null。 */
export function decodeConfigHash(input: string): GameConfig | null {
  try {
    const raw = String(input ?? '').trim();
    const m = /(?:^|[#&?])c=([A-Za-z0-9_-]+)/.exec(raw);
    const token = m ? m[1]! : raw.replace(/^#/, '');
    if (!/^[A-Za-z0-9_-]+$/.test(token)) return null;
    const json = new TextDecoder().decode(base64UrlToBytes(token));
    const parsed = JSON.parse(json) as Record<string, unknown>;
    if (parsed && typeof parsed === 'object' && 'v' in parsed && typeof parsed.t === 'string') {
      // compact → 完整结构
      const b = Array.isArray(parsed.b) ? parsed.b : [];
      const full = {
        schema: CONFIG_SCHEMA,
        template: parsed.t,
        brand: { name: b[0], subtitle: b[1] },
        theme: parsed.th,
        stylePack: parsed.sp,
        accent: parsed.a,
        options: parsed.o,
        ...(parsed.as ? { assets: parsed.as } : {}),
      };
      return tryNormalizeConfig(full);
    }
    return tryNormalizeConfig(parsed);
  } catch {
    return null;
  }
}

/** 8 位十六进制配置指纹（缓存命名 / 导出文件名用，非安全用途）。 */
export function configDigest(config: GameConfig): string {
  const c = normalizeConfig(config);
  const key = JSON.stringify([c.template, c.brand.name, c.brand.subtitle, c.theme, c.stylePack, c.accent, c.options, c.assets ?? null]);
  return fnv1a32(key).toString(16).padStart(8, '0');
}

/** 导出文件名用的安全 slug（ASCII 字母数字连字符，最多 24 字符）。 */
export function exportFileBase(config: GameConfig): string {
  const c = normalizeConfig(config);
  const ascii = c.brand.name
    .normalize('NFKD')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 24);
  const base = ascii || c.template;
  return `${base}-${configDigest(c)}`;
}

/** 给运行时 / Studio 头部用的摘要（测试断言与 DATA 属性）。 */
export function configSummary(config: GameConfig): { template: TemplateSlug; brand: string; theme: ThemeKey; stylePack: StylePackKey; accent: string; options: Record<string, OptionValue>; digest: string; sw: boolean } {
  const c = normalizeConfig(config);
  return {
    template: c.template,
    brand: c.brand.name,
    theme: c.theme,
    stylePack: c.stylePack,
    accent: c.accent,
    options: { ...c.options },
    digest: configDigest(c),
    sw: c.publish?.sw !== false,
  };
}