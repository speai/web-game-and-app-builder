// 运行时白标：从 window.__GAME_CONFIG__（导出包 game-config.js）或 URL hash #c=（Studio 预览）读取配置，
// 并应用到当前页面（<style id="g3d-whitelabel"> / title / meta / 启动屏品牌 / canvas aria-label）。
// 四款旗舰 app 共用；纯读取逻辑 parseRuntimeConfig 不碰 DOM，便于单测。

import { configDigest, decodeConfigHash, tryNormalizeConfig, type GameConfig } from './config.js';
import { STUDIO_THEMES } from './theme.js';
import { brandTextFor, buildWhitelabelCss, seoDescription, seoTitle } from './whitelabel.js';
import type { TemplateSlug } from './templates.js';

export type RuntimeConfigSource = 'window' | 'hash' | 'none';

export interface RuntimeConfigResult {
  config: GameConfig | null;
  source: RuntimeConfigSource;
}

/** 纯函数：window 全局配置优先于 URL hash；模板不匹配视为未命中（不把 hoops 配置套到 whack3d 上）。 */
export function parseRuntimeConfig(rawWindowConfig: unknown, hash: string, slug: TemplateSlug): RuntimeConfigResult {
  let fromWindow: GameConfig | null = null;
  if (typeof rawWindowConfig === 'string') {
    try {
      fromWindow = tryNormalizeConfig(JSON.parse(rawWindowConfig));
    } catch {
      fromWindow = null;
    }
  } else if (rawWindowConfig && typeof rawWindowConfig === 'object') {
    fromWindow = tryNormalizeConfig(rawWindowConfig);
  }
  if (fromWindow && fromWindow.template === slug) return { config: fromWindow, source: 'window' };
  const m = /(?:^|[#&?])c=([A-Za-z0-9_-]+)/.exec(String(hash ?? ''));
  const token = m?.[1];
  if (token) {
    const fromHash = decodeConfigHash(token);
    if (fromHash && fromHash.template === slug) return { config: fromHash, source: 'hash' };
  }
  return { config: null, source: 'none' };
}

export interface WhitelabelRuntime {
  slug: TemplateSlug;
  config: GameConfig | null;
  source: RuntimeConfigSource;
  /** 品牌文案覆盖（仅 title/subtitle 两个 key；无配置或非品牌 key 返回 null） */
  brandText(key: string): string | null;
  /** 是否允许注册 Service Worker（静态站点包 / 单文件导出为 false） */
  pwaAllowed(): boolean;
  themeKey(): GameConfig['theme'] | null;
  stylePackKey(): GameConfig['stylePack'] | null;
  optionsOf(): Record<string, string | number | boolean>;
  dispose(): void;
}

function setMeta(doc: Document, name: string, content: string): void {
  let el = doc.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!el) {
    el = doc.createElement('meta');
    el.name = name;
    doc.head.appendChild(el);
  }
  el.content = content;
}

/** 把配置应用到 DOM（重复调用幂等：复用同名 <style> / <meta>）。 */
export function applyWhitelabelToDocument(slug: TemplateSlug, config: GameConfig, doc: Document = document): void {
  const css = buildWhitelabelCss(slug, config);
  let style = doc.getElementById('g3d-whitelabel') as HTMLStyleElement | null;
  if (!style) {
    style = doc.createElement('style');
    style.id = 'g3d-whitelabel';
    doc.head.appendChild(style);
  }
  style.textContent = css;
  doc.title = seoTitle(slug, config);
  setMeta(doc, 'theme-color', STUDIO_THEMES[config.theme]?.bg ?? '#101114');
  setMeta(doc, 'description', seoDescription(slug, config));
  setMeta(doc, 'apple-mobile-web-app-title', config.brand.name);
  setMeta(doc, 'application-name', config.brand.name);
  const bootBrand = doc.querySelector<HTMLElement>('.boot-brand');
  if (bootBrand) bootBrand.textContent = config.brand.name;
  const bootSub = doc.querySelector<HTMLElement>('.boot-sub');
  if (bootSub) bootSub.textContent = config.brand.subtitle;
  const canvas = doc.querySelector<HTMLElement>('canvas#gl, canvas.game-canvas');
  if (canvas) canvas.setAttribute('aria-label', `${config.brand.name} 3D 画面`);
  const root = doc.documentElement;
  root.dataset.g3dTemplate = slug;
  root.dataset.g3dTheme = config.theme;
  root.dataset.g3dStyle = config.stylePack;
  root.dataset.g3dDigest = configDigest(config);
}

/** 创建运行时（浏览器环境）；SSR / Node 测试环境返回空实现。 */
export function createWhitelabelRuntime(slug: TemplateSlug): WhitelabelRuntime {
  const hasDom = typeof window !== 'undefined' && typeof document !== 'undefined';
  let config: GameConfig | null = null;
  let source: RuntimeConfigSource = 'none';
  if (hasDom) {
    try {
      const res = parseRuntimeConfig((window as unknown as { __GAME_CONFIG__?: unknown }).__GAME_CONFIG__, window.location.hash, slug);
      config = res.config;
      source = res.source;
      if (config) applyWhitelabelToDocument(slug, config, document);
    } catch {
      config = null;
      source = 'none';
    }
  }
  const active = config;
  return {
    slug,
    config,
    source,
    brandText(key: string): string | null {
      if (!active) return null;
      return brandTextFor(slug, active, key);
    },
    pwaAllowed(): boolean {
      return !(active && active.publish && active.publish.sw === false);
    },
    themeKey(): GameConfig['theme'] | null {
      return active ? active.theme : null;
    },
    stylePackKey(): GameConfig['stylePack'] | null {
      return active ? active.stylePack : null;
    },
    optionsOf(): Record<string, string | number | boolean> {
      return active ? { ...active.options } : {};
    },
    dispose(): void {
      if (hasDom) {
        const style = document.getElementById('g3d-whitelabel');
        if (style) style.remove();
      }
    },
  };
}