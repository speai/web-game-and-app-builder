import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { createAdapter3d, toGameConfig3d, clearBundleCache3d, type CatalogEntry, type CatalogFile, type EngineAdapter } from '../src/index';
import { createNodeSource } from '../src/source-node';
import type { EngineConfig } from '../src/types';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const catalog = JSON.parse(readFileSync(path.join(REPO_ROOT, 'catalog', 'catalog.json'), 'utf8')) as CatalogFile;
const src = createNodeSource(REPO_ROOT);

let adapter: EngineAdapter;
let lane: CatalogEntry;

beforeAll(() => {
  clearBundleCache3d();
  adapter = createAdapter3d(catalog);
  lane = adapter.getTemplate('3d:lane-runner')!;
});

describe('3D 适配器 · 模板与默认配置', () => {
  it('从统一目录拿到 20 个 3D 旗舰，getTemplate 可按 id 取回', () => {
    expect(adapter.listTemplates()).toHaveLength(20);
    expect(lane.slug).toBe('lane-runner');
  });

  it('20 个 3D 默认配置全部通过 studio-core 校验', () => {
    for (const entry of adapter.listTemplates()) {
      const cfg = adapter.getDefaultConfig(entry);
      const res = adapter.validateConfig(entry, cfg);
      expect(res.errors, entry.id).toEqual([]);
      expect(res.ok, entry.id).toBe(true);
    }
  });

  it('3d:lane-runner 默认配置来自模板默认品牌 / 主题 / 调色预设 / 选项', () => {
    const cfg = adapter.getDefaultConfig(lane);
    expect(cfg.engine).toBe('3d');
    expect(cfg.name).toBe('车道疾跑');
    expect(cfg.theme).toBe('midnight');
    expect(cfg.stylePack).toBe('dusk');
    expect(cfg.options.difficulty).toBe('standard');
    expect(cfg.options.powerUps).toBe(true);
    expect(cfg.options.startTheme).toBe(-1);
  });

  it('校验：空名称 / 非法主色 / 非法选项 / 超长副标题都会被拒绝', () => {
    const cfg = adapter.getDefaultConfig(lane);
    const bad: EngineConfig = {
      ...cfg,
      name: '   ',
      tagline: '这是一个超过四十个字的副标题'.repeat(4),
      accent: 'red',
      options: { ...cfg.options, difficulty: 'impossible' },
    };
    const res = adapter.validateConfig(lane, bad);
    expect(res.ok).toBe(false);
    const paths = res.errors.map((e) => e.path);
    expect(paths).toContain('brand.name');
    expect(paths).toContain('brand.subtitle');
    expect(paths).toContain('accent');
    expect(paths).toContain('options.difficulty');
  });

  it('toGameConfig 保留选项类型（数字 / 布尔），并回退非法值为默认', () => {
    const cfg = adapter.getDefaultConfig(lane);
    cfg.options.rushSeconds = 90;
    cfg.options.powerUps = false;
    const native = toGameConfig3d(lane, cfg);
    expect(native.options.rushSeconds).toBe(90);
    expect(native.options.powerUps).toBe(false);
    expect(native.options.difficulty).toBe('standard');
  });
});

describe('3D 适配器 · 预览', () => {
  it('buildPreview 给出 iframe URL，配置编码进 #c= 且可解回', async () => {
    const cfg = adapter.getDefaultConfig(lane);
    cfg.name = '午夜赛道';
    cfg.theme = 'ember';
    cfg.stylePack = 'neon';
    cfg.options.difficulty = 'intense';
    const spec = await adapter.buildPreview(lane, cfg, src, { stamp: 42 });
    expect(spec.kind).toBe('url');
    if (spec.kind !== 'url') return;
    expect(spec.url).toContain('/forge-assets/3d/games/lane-runner/index.html?preview=1&nosw=1&governor=0&stamp=42#c=');
    const hash = spec.url.split('#c=')[1]!;
    const { decodeConfigHash } = await import('../../../engines/3d/packages/studio-core/dist/index.js');
    const back = decodeConfigHash(hash)!;
    expect(back.template).toBe('lane-runner');
    expect(back.brand.name).toBe('午夜赛道');
    expect(back.theme).toBe('ember');
    expect(back.stylePack).toBe('neon');
    expect(back.options.difficulty).toBe('intense');
  });
});

describe('3D 适配器 · 导出（3d:lane-runner，Node 直读 .studio-bundles）', () => {
  it('exportSingle 组装单文件 HTML，体积在硬上限内并给出档位', async () => {
    const cfg = adapter.getDefaultConfig(lane);
    cfg.name = 'SpecForge 赛道';
    const res = await adapter.exportSingle(lane, cfg, src);
    expect(res.files).toHaveLength(1);
    const f = res.files[0]!;
    expect(f.filename).toMatch(/-lane-runner-single\.html$/);
    expect(f.filename).toMatch(/^specforge-.*-lane-runner-single\.html$/);
    expect(res.totalBytes).toBe(f.bytes.byteLength);
    expect(res.totalBytes).toBeGreaterThan(1_000_000);
    expect(res.totalBytes).toBeLessThan(20 * 1024 * 1024);
    expect(['ok', 'warn']).toContain(res.tier);
    const html = new TextDecoder().decode(f.bytes);
    expect(html).toContain('window.__G3D_SINGLE_FILE__');
    expect(html).toContain('SpecForge 赛道');
    expect(html.startsWith('<!doctype html>') || html.startsWith('<!DOCTYPE html>')).toBe(true);
  });

  it('exportZip(static) 产出 PK 头 ZIP 并给出 zip 预算档位', async () => {
    const cfg = adapter.getDefaultConfig(lane);
    const res = await adapter.exportZip(lane, cfg, src, 'static');
    const f = res.files[0]!;
    expect(f.filename).toMatch(/-static\.zip$/);
    expect(Array.from(f.bytes.slice(0, 2))).toEqual([0x50, 0x4b]);
    expect(res.totalBytes).toBeGreaterThan(1_000_000);
    expect(res.tier).not.toBe('fail');
  });

  it('exportZip(pwa) 与 static 的文件名区分开', async () => {
    const cfg = adapter.getDefaultConfig(lane);
    const res = await adapter.exportZip(lane, cfg, src, 'pwa');
    expect(res.files[0]!.filename).toMatch(/-pwa\.zip$/);
    expect(res.tier).not.toBe('fail');
  });

  it('许可信息来自目录台账（代码 MIT + 上游模型清单）', () => {
    const lic = adapter.getLicenseInfo(lane);
    expect(lic.code).toBe('MIT');
    expect(lic.models.length).toBeGreaterThan(0);
    expect(lic.models.join(' ')).toContain('Apache-2.0');
  });
});
