import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createAdapters, createFullAdapterRegistry, AdapterRegistry, type CatalogFile, type EngineAdapter } from '../src/index';

const catalog = JSON.parse(readFileSync(resolve(__dirname, '../../../catalog/catalog.json'), 'utf8')) as CatalogFile;
const stubAdapter = (id: string) => ({ id, label: `扩展-${id}` }) as unknown as EngineAdapter;

describe('引擎适配器开放注册表（扩展性）', () => {
  it('内置 2D / 3D / Web 应用按目录创建', () => {
    const adapters = createAdapters(catalog);
    expect(adapters['2d'].id).toBe('2d');
    expect(adapters['3d'].id).toBe('3d');
    expect(adapters['web'].id).toBe('web');
    expect(adapters['2d'].listTemplates().length).toBe(catalog.counts.byEngine['2d']);
    expect(adapters['3d'].listTemplates().length).toBe(catalog.counts.byEngine['3d']);
    expect(adapters['web'].listTemplates().length).toBe(catalog.counts.byEngine.web);
  });

  it('无需改动已有引擎即可注册非游戏产线（image / music / app）', () => {
    const registry = createFullAdapterRegistry(catalog, [stubAdapter('image'), stubAdapter('music'), stubAdapter('app')]);
    expect(registry.ids()).toEqual(['2d', '3d', 'web', 'image', 'music', 'app']);
    expect(registry.has('music')).toBe(true);
    expect(registry.get('music')?.label).toBe('扩展-music');
    expect(registry.require('image').id).toBe('image');
    expect(registry.list().map((a) => a.id)).toEqual(['2d', '3d', 'web', 'image', 'music', 'app']);
  });

  it('createAdapters 的 extraAdapters 可按 id 叠加与覆盖，且不污染内置引擎', () => {
    const base = createAdapters(catalog);
    const extended = createAdapters(catalog, [stubAdapter('video'), { id: '2d', label: '2D 覆盖版' } as unknown as EngineAdapter]);
    expect(Object.keys(extended).sort()).toEqual(['2d', '3d', 'video', 'web']);
    expect(extended['2d'].label).toBe('2D 覆盖版');
    expect(extended['3d'].id).toBe('3d');
    expect(base['2d'].label).not.toBe('2D 覆盖版');
  });

  it('非法注册（空 id）与未注册 id 的 require 给出明确报错', () => {
    const registry = new AdapterRegistry();
    expect(() => registry.register({ id: '', label: 'x' } as unknown as EngineAdapter)).toThrow(/不能为空/);
    expect(() => registry.require('nope')).toThrow(/未注册的引擎/);
    registry.register(stubAdapter('image'));
    expect(registry.require('image').id).toBe('image');
  });
});
