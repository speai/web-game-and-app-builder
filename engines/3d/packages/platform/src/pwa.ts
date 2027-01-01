// PWA：manifest 字段校验（不依赖文件系统，纯函数）+ Service Worker 注册（不支持时静默降级）。

export interface PwaIcon {
  src: string;
  sizes: string;
  type: string;
  purpose?: string;
}

export interface PwaManifest {
  id: string;
  name: string;
  short_name: string;
  description: string;
  start_url: string;
  scope: string;
  display: 'standalone' | 'fullscreen' | 'minimal-ui';
  orientation: 'portrait' | 'landscape' | 'any';
  background_color: string;
  theme_color: string;
  lang: string;
  icons: PwaIcon[];
}

export interface ManifestValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

/** 旗舰 PWA 基线 manifest：每个 app 的 game.config.json 生成真实 manifest 时以它为模板 */
export const BASELINE_PWA_MANIFEST: PwaManifest = {
  id: 'games3d-app',
  name: '3D 游戏',
  short_name: '3D 游戏',
  description: '旗舰级 3D 网页游戏 · 全屏 App 体验',
  start_url: './',
  scope: './',
  display: 'standalone',
  orientation: 'any',
  background_color: '#070b18',
  theme_color: '#070b18',
  lang: 'zh-CN',
  icons: [
    { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const ALLOWED_DISPLAY = new Set(['standalone', 'fullscreen', 'minimal-ui']);
const ALLOWED_ORIENTATION = new Set(['portrait', 'landscape', 'any']);

/** 校验 manifest 必需字段、图标 192/512、maskable 建议项、颜色格式等 */
export function validateManifestFields(input: Record<string, unknown>): ManifestValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const str = (key: string): string => (typeof input[key] === 'string' ? (input[key] as string).trim() : '');
  for (const key of ['id', 'name', 'short_name', 'start_url']) {
    if (!str(key)) errors.push(`missing required string field "${key}"`);
  }
  if (str('start_url') && !str('scope')) warnings.push('scope is empty; default scope will be used');
  if (!ALLOWED_DISPLAY.has(str('display'))) errors.push('display must be one of standalone | fullscreen | minimal-ui');
  if (!ALLOWED_ORIENTATION.has(str('orientation'))) errors.push('orientation must be one of portrait | landscape | any');
  for (const key of ['background_color', 'theme_color']) {
    if (!HEX_COLOR.test(str(key))) errors.push(`${key} must be a #rrggbb hex color`);
  }
  const icons = Array.isArray(input.icons) ? (input.icons as unknown[]) : [];
  if (icons.length === 0) errors.push('icons must contain at least 192x192 and 512x512 PNG entries');
  let has192 = false;
  let has512 = false;
  let hasMaskable = false;
  let hasAny = false;
  for (const entry of icons) {
    if (typeof entry !== 'object' || entry === null) {
      errors.push('icon entry must be an object');
      continue;
    }
    const icon = entry as Record<string, unknown>;
    const src = typeof icon.src === 'string' ? icon.src.trim() : '';
    const sizes = typeof icon.sizes === 'string' ? icon.sizes.trim() : '';
    const type = typeof icon.type === 'string' ? icon.type.trim() : '';
    const purpose = typeof icon.purpose === 'string' ? icon.purpose.trim() : 'any';
    if (!src) errors.push('icon entry missing src');
    if (type !== 'image/png') errors.push(`icon ${src || '?'} must be image/png`);
    if (sizes === '192x192') has192 = true;
    if (sizes === '512x512') has512 = true;
    if (purpose.includes('maskable')) hasMaskable = true;
    if (purpose.includes('any')) hasAny = true;
  }
  if (!has192) errors.push('icons must include a 192x192 icon');
  if (!has512) errors.push('icons must include a 512x512 icon');
  if (!hasMaskable) warnings.push('no maskable icon; Android adaptive icons may be letterboxed');
  if (!hasAny) warnings.push('no purpose=any icon');
  return { ok: errors.length === 0, errors, warnings };
}

export interface ServiceWorkerLike {
  state?: string;
  postMessage?(message: unknown): void;
  addEventListener?(type: string, listener: () => void): void;
  removeEventListener?(type: string, listener: () => void): void;
}

export interface ServiceWorkerRegistrationLike {
  installing?: ServiceWorkerLike | null;
  waiting?: ServiceWorkerLike | null;
  active?: ServiceWorkerLike | null;
  addEventListener?(type: string, listener: () => void): void;
  removeEventListener?(type: string, listener: () => void): void;
  update?(): Promise<void>;
}

export interface ServiceWorkerRegisterResult {
  registered: boolean;
  reason?: string;
  /** 0.11.0：注册成功时返回 registration 句柄，供 SW 更新提示监听 updatefound / waiting。 */
  registration?: ServiceWorkerRegistrationLike;
}

export interface ServiceWorkerContainerLike {
  register(scriptURL: string, options?: { scope?: string }): Promise<unknown>;
  controller?: ServiceWorkerLike | null;
  addEventListener?(type: string, listener: () => void): void;
  removeEventListener?(type: string, listener: () => void): void;
}

export async function registerServiceWorker(
  container: ServiceWorkerContainerLike | undefined | null,
  scriptUrl = '/sw.js',
  scope = '/',
): Promise<ServiceWorkerRegisterResult> {
  if (!container || typeof container.register !== 'function') {
    return { registered: false, reason: 'unsupported' };
  }
  try {
    const registration = await container.register(scriptUrl, { scope });
    const handle = registration && typeof registration === 'object' ? (registration as ServiceWorkerRegistrationLike) : undefined;
    return { registered: true, registration: handle };
  } catch (err) {
    return { registered: false, reason: err instanceof Error ? err.message : String(err) };
  }
}