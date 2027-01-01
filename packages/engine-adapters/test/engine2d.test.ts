import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { readStoredZip } from '../../../engines/2d/apps/studio/src/zip';
import { createAdapter2d, brandIdFor2d, toRuntimeConfig2d, type CatalogEntry, type CatalogFile, type EngineAdapter, type PwaIconRenderer } from '../src/index';
import { createNodeSource } from '../src/source-node';
import type { EngineConfig } from '../src/types';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const catalog = JSON.parse(readFileSync(path.join(REPO_ROOT, 'catalog', 'catalog.json'), 'utf8')) as CatalogFile;
const src = createNodeSource(REPO_ROOT);

let adapter: EngineAdapter;
let e2048: CatalogEntry;

beforeAll(() => {
  adapter = createAdapter2d(catalog);
  e2048 = adapter.getTemplate('2d:2048')!;
});

describe('2D 适配器 · 模板与默认配置', () => {
  it('从统一目录拿到 123 个 2D 模板，getTemplate 可按 id 取回', () => {
    expect(adapter.listTemplates()).toHaveLength(123);
    expect(e2048).toBeTruthy();
    expect(e2048.slug).toBe('2048');
  });

  it('143 条目录里的 123 个 2D 默认配置全部通过校验', () => {
    for (const entry of adapter.listTemplates()) {
      const cfg = adapter.getDefaultConfig(entry);
      const res = adapter.validateConfig(entry, cfg);
      expect(res.errors, entry.id).toEqual([]);
      expect(res.ok, entry.id).toBe(true);
    }
  });

  it('2d:2048 默认配置是 2048 的默认品牌与玩法', () => {
    const cfg = adapter.getDefaultConfig(e2048);
    expect(cfg.engine).toBe('2d');
    expect(cfg.name).toBe('数字合并');
    expect(cfg.theme).toBe('cream');
    expect(cfg.options).toEqual({ size: '4', target: '2048' });
  });

  it('校验：超长名称 / 未知皮肤 / 非法选项值都会被指出', () => {
    const cfg = adapter.getDefaultConfig(e2048);
    const bad: EngineConfig = { ...cfg, name: '这是一个超过二十个字名字的游戏名字真的非常非常长', theme: 'nope', options: { ...cfg.options, size: '9' } };
    const res = adapter.validateConfig(e2048, bad);
    expect(res.ok).toBe(false);
    const paths = res.errors.map((e) => e.path);
    expect(paths).toContain('name');
    expect(paths).toContain('theme');
    expect(paths).toContain('options.size');
  });

  it('品牌 id 确定性可复现，且中文名也有 ASCII 安全前缀', () => {
    const a = brandIdFor2d('2048', '数字合并');
    const b = brandIdFor2d('2048', '数字合并');
    expect(a).toBe(b);
    expect(a).toMatch(/^sf-[a-z0-9-]+$/);
    expect(brandIdFor2d('2048', '数字合并')).not.toBe(brandIdFor2d('2048', '另一款游戏'));
    expect(brandIdFor2d('2048', 'My 2048 Pro')).toMatch(/^sf-my-2048-pro-/);
  });

  it('toRuntimeConfig 把选项交给模板的 toGameConfig（size/target 会进入 game 配置）', () => {
    const cfg = adapter.getDefaultConfig(e2048);
    cfg.options.size = '5';
    cfg.options.target = '4096';
    const rc = toRuntimeConfig2d(e2048, cfg);
    expect(rc.brand.storagePrefix).toBe('games:');
    expect(rc.brand.defaultTheme).toBe('cream');
    expect(Object.keys(rc.brand.themeColors)).toHaveLength(6);
    expect(JSON.stringify(rc.game)).toContain('4096');
  });
});

describe('2D 适配器 · 预览与导出（2d:2048，Node 直读引擎产物）', () => {
  it('buildPreview 产出与导出同源的单文件 HTML', async () => {
    const cfg = adapter.getDefaultConfig(e2048);
    const preview = await adapter.buildPreview(e2048, cfg, src);
    expect(preview.kind).toBe('srcdoc');
    if (preview.kind !== 'srcdoc') return;
    expect(preview.html).toContain('<!doctype html>');
    expect(preview.html).toContain('window.__GAME_CONFIG__');
    expect(preview.html).toContain('data-theme="cream"');
    expect(preview.html).toContain('数字合并');
    expect(preview.html.length).toBeGreaterThan(50_000);
    // 2D 全面 AI 化：L0 主视觉 + L1 循环 BGM 从素材工坊读取并内联 + 署名注释
    expect(preview.html).toContain('id="sf-keyart"');
    expect(preview.html).toContain('data:image/webp;base64,');
    expect(preview.html).toContain('id="sf-bgm"');
    expect(preview.html).toContain('data:audio/mpeg;base64,');
    expect(preview.html).toContain('id="sf-bgm-ctl"');
    expect(preview.html).toContain('SpecForge Asset Forge · 「keyart」© SpecForge Contributors');
    expect(preview.html).toContain('3d:match3-3d:bgm-candy');
    expect(preview.html).toContain('CC BY 4.0');
    expect(preview.html).toContain('window.__GAME_CONFIG__={"brand"');
    expect(preview.html).toContain('"assets":{"mode":"standard","keyArtInline":true,"bgmInline":true,');
    expect(preview.html).toContain('"bgmTitle":"bgm-candy（2D 无缝循环母带）"');
    // base64 只内联一份：BGM / 主视觉都不能在 __GAME_CONFIG__ 里重复
    expect(preview.html.match(/data:audio\/mpeg;base64,/g)?.length).toBe(1);
    expect(preview.html.match(/data:image\/webp;base64,/g)?.length).toBe(1);
    expect(preview.html).not.toContain('"bgm":"data:audio');
    expect(preview.html).not.toContain('"keyArt":"data:image');
  });

  it('素材档位：rich 叠加 L2 底纹；light 只内联 256 小图不含 BGM；none 纯程序化无素材层', async () => {
    const base = adapter.getDefaultConfig(e2048);
    const rich = await adapter.buildPreview(e2048, { ...base, assetMode: 'rich' }, src);
    if (rich.kind !== 'srcdoc') throw new Error('expected srcdoc');
    expect(rich.html).toContain('"assets":{"mode":"rich","keyArtInline":true,"textureInline":true,"bgmInline":true,');
    expect(rich.html).toContain('2d:2048:texture');
    // 主视觉 + L2 底纹各一份，BGM 仍只一份
    expect(rich.html.match(/data:image\/webp;base64,/g)?.length).toBe(2);
    expect(rich.html.match(/data:audio\/mpeg;base64,/g)?.length).toBe(1);
    expect(rich.html).toContain('url("data:image/webp;base64,');
    expect(rich.html).toContain('center/512px repeat');
    const std = await adapter.buildPreview(e2048, base, src);
    if (std.kind !== 'srcdoc') throw new Error('expected srcdoc');
    expect(std.html.length).toBeGreaterThan(rich.html.length - 200_000);
    expect(rich.html.length).toBeGreaterThan(std.html.length);
    expect(std.html).not.toContain('2d:2048:texture');

    // puzzle（网格拼图）按 L2 计划不加底纹：rich 自动退化为 standard 效果
    const water = adapter.getTemplate('2d:water')!;
    const gridRich = await adapter.buildPreview(water, { ...adapter.getDefaultConfig(water), assetMode: 'rich' }, src);
    if (gridRich.kind !== 'srcdoc') throw new Error('expected srcdoc');
    expect(gridRich.html).toContain('"mode":"rich"');
    expect(gridRich.html).not.toContain(':texture');

    const light = await adapter.buildPreview(e2048, { ...base, assetMode: 'light' }, src);
    if (light.kind !== 'srcdoc') throw new Error('expected srcdoc');
    expect(light.html).toContain('id="sf-keyart"');
    expect(light.html).toContain('"assets":{"mode":"light","keyArtInline":true,');
    expect(light.html.match(/data:image\/webp;base64,/g)?.length).toBe(1);
    expect(light.html).not.toContain('id="sf-bgm"');
    expect(light.html).not.toContain('data:audio/mpeg;base64,');
    expect(light.html.length).toBeLessThan(1_200_000);

    expect(light.html.length).toBeLessThan(std.html.length * 0.6, 'light 档位应显著小于 standard');

    const none = await adapter.buildPreview(e2048, { ...base, assetMode: 'none' }, src);
    if (none.kind !== 'srcdoc') throw new Error('expected srcdoc');
    expect(none.html).not.toContain('id="sf-keyart"');
    expect(none.html).not.toContain('id="sf-bgm"');
    expect(none.html).not.toContain('"assets":');
    expect(none.html).not.toContain('SpecForge Asset Forge ·');
    expect(none.html.length).toBeLessThan(700_000);

    const bad = adapter.validateConfig(e2048, { ...base, assetMode: 'ultra' as never });
    expect(bad.ok).toBe(false);
    expect(bad.errors.map((e) => e.path)).toContain('assetMode');
  });

  it('exportSingle 输出单文件 HTML；换皮肤 / 换选项会反映到成品里', async () => {
    const cfg = adapter.getDefaultConfig(e2048);
    const r1 = await adapter.exportSingle(e2048, cfg, src);
    expect(r1.files).toHaveLength(1);
    const f = r1.files[0]!;
    expect(f.filename).toMatch(/^sf-.*\.html$/);
    expect(f.mime).toContain('text/html');
    expect(new TextDecoder().decode(f.bytes)).toContain('data-theme="cream"');
    expect(r1.totalBytes).toBe(f.bytes.byteLength);

    const cfg2: EngineConfig = { ...cfg, theme: 'midnight', name: '午夜 2048', options: { size: '3', target: '1024' } };
    const r2 = await adapter.exportSingle(e2048, cfg2, src);
    const html2 = new TextDecoder().decode(r2.files[0]!.bytes);
    expect(html2).toContain('data-theme="midnight"');
    expect(html2).toContain('午夜 2048');
    expect(html2).toContain('1024');
    expect(r2.files[0]!.filename).not.toBe(f.filename);
  });

  it('exportZip(pwa) 产出合法 ZIP：素材外置 assets/ 原样分发 + SW 预缓存 + README 署名', async () => {
    const cfg = adapter.getDefaultConfig(e2048);
    const stubIcons: PwaIconRenderer = {
      render: async (_glyph, _look, size) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, size & 0xff, (size >> 8) & 0xff]),
    };
    const r = await adapter.exportZip(e2048, cfg, src, 'pwa', stubIcons);
    const zip = r.files[0]!;
    expect(zip.filename).toMatch(/-pwa\.zip$/);
    expect(Array.from(zip.bytes.slice(0, 4))).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const files = readStoredZip(zip.bytes);
    const names = files.map((f) => f.name);
    expect(names).toEqual(['index.html', 'manifest.webmanifest', 'sw.js', 'icon-192.png', 'icon-512.png', 'assets/keyart.webp', 'assets/bgm.mp3', 'README.txt']);
    const manifest = JSON.parse(new TextDecoder().decode(files.find((f) => f.name === 'manifest.webmanifest')!.data)) as { name: string; icons: unknown[] };
    expect(manifest.name).toBe('数字合并');
    expect(manifest.icons).toHaveLength(2);
    const html = new TextDecoder().decode(files.find((f) => f.name === 'index.html')!.data);
    expect(html).toContain('<link rel="manifest" href="./manifest.webmanifest" />');
    // 外置引用，不再 base64 内联膨胀
    expect(html).toContain('assets/keyart.webp');
    expect(html).toContain('assets/bgm.mp3');
    expect(html).not.toContain('data:audio/mpeg;base64,');
    expect(html).not.toContain('data:image/webp;base64,');
    expect(html).toContain('"keyArtPath":"assets/keyart.webp"');
    expect(html).toContain('"bgmPath":"assets/bgm.mp3"');
    expect(html).toContain('SpecForge Asset Forge ·');
    expect(r.budgetNote).toContain('assets/');
    const sw = new TextDecoder().decode(files.find((f) => f.name === 'sw.js')!.data);
    expect(sw).toContain("'./assets/keyart.webp'");
    expect(sw).toContain("'./assets/bgm.mp3'");
    const readme = new TextDecoder().decode(files.find((f) => f.name === 'README.txt')!.data);
    expect(readme).toContain('assets/keyart.webp');
    expect(readme).toContain('CC BY 4.0');
    expect(readme).toContain('SpecForge Contributors');
    // assets/ 内是原始字节：大小与素材库原文件一致（不是 base64）
    const keyBytes = files.find((f) => f.name === 'assets/keyart.webp')!.data;
    const bgmBytes = files.find((f) => f.name === 'assets/bgm.mp3')!.data;
    expect(keyBytes.length).toBeGreaterThan(1000);
    expect(bgmBytes.length).toBeGreaterThan(100000);
    expect(html.length).toBeLessThan(700_000, 'index.html 只含 runtime 与引用，不再包含大段 base64 素材');

    // rich 档位 PWA：额外外置 assets/texture.webp 且 SW 预缓存
    const rich = await adapter.exportZip(e2048, { ...cfg, assetMode: 'rich' }, src, 'pwa', stubIcons);
    const rfiles = readStoredZip(rich.files[0]!.bytes);
    expect(rfiles.map((f) => f.name)).toContain('assets/texture.webp');
    const rsw = new TextDecoder().decode(rfiles.find((f) => f.name === 'sw.js')!.data);
    expect(rsw).toContain("'./assets/texture.webp'");
  });

  it('2D 不支持静态站点包', async () => {
    const cfg = adapter.getDefaultConfig(e2048);
    await expect(adapter.exportZip(e2048, cfg, src, 'static')).rejects.toThrow(/PWA/);
  });

  it('许可说明为 MIT 代码 + 程序化玩法素材 + CC BY 4.0 AI 主视觉与复用 BGM（7 个上游 token）', () => {
    const lic = adapter.getLicenseInfo(e2048);
    expect(lic.code).toBe('MIT');
    expect(lic.models).toEqual([
      'z_image_turbo_int8_convrot.safetensors',
      'qwen_3_4b.safetensors',
      'ae.safetensors',
      'acestep_v1.5_xl_turbo_bf16.safetensors',
      'ace_1.5_vae.safetensors',
      'qwen_0.6b_ace15.safetensors',
      'qwen_4b_ace15.safetensors',
    ]);
    expect(lic.assets).toContain('程序化原创');
    expect(lic.assets).toContain('CC BY 4.0');
    expect(lic.assets).toContain('Z-Image-Turbo');
    expect(lic.assets).toContain('ACE-Step 1.5 XL Turbo');
    expect(lic.assets).toContain('跨引擎复用');
  });
});

describe('2D 适配器 · 英文固定标签翻译层（M3）', () => {
  const stubIcons: PwaIconRenderer = {
    render: async (_glyph, _look, size) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, size & 0xff, (size >> 8) & 0xff]),
  };

  it('中文模式不注入翻译层；英文预览注入词典 / DOM 与 Canvas 翻译脚本且位于 runtime 之前', async () => {
    const cfg = adapter.getDefaultConfig(e2048);
    const zh = await adapter.buildPreview(e2048, { ...cfg, assetMode: 'none' }, src);
    if (zh.kind !== 'srcdoc') throw new Error('expected srcdoc');
    expect(zh.html).not.toContain('__SF_I18N_2D__');
    const en = await adapter.buildPreview(e2048, { ...cfg, assetMode: 'none', lang: 'en' }, src);
    if (en.kind !== 'srcdoc') throw new Error('expected srcdoc');
    expect(en.html).toContain('lang="en"');
    expect(en.html).toContain('__SF_I18N_2D__');
    expect(en.html).toContain('__sfI18nPatched');
    expect(en.html).toContain('"背景音乐：点击静音":"Background music: click to mute"');
    expect(en.html.indexOf('window.__GAME_CONFIG__')).toBeLessThan(en.html.indexOf('__SF_I18N_2D__'));
  });

  it('英文单文件与 PWA 套件都带翻译层；中文 PWA 不带', async () => {
    const cfg = adapter.getDefaultConfig(e2048);
    const enSingle = await adapter.exportSingle(e2048, { ...cfg, assetMode: 'none', lang: 'en' }, src);
    expect(new TextDecoder().decode(enSingle.files[0]!.bytes)).toContain('__SF_I18N_2D__');
    const enZip = await adapter.exportZip(e2048, { ...cfg, assetMode: 'none', lang: 'en' }, src, 'pwa', stubIcons);
    const enHtml = new TextDecoder().decode(readStoredZip(enZip.files[0]!.bytes).find((f) => f.name === 'index.html')!.data);
    expect(enHtml).toContain('__SF_I18N_2D__');
    const zhZip = await adapter.exportZip(e2048, { ...cfg, assetMode: 'none' }, src, 'pwa', stubIcons);
    const zhHtml = new TextDecoder().decode(readStoredZip(zhZip.files[0]!.bytes).find((f) => f.name === 'index.html')!.data);
    expect(zhHtml).not.toContain('__SF_I18N_2D__');
  });
});
