import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { resolveAssetFile } from '../src/asset-paths';
import { runtime2dUrl, games3dUrl, bundle3dUrl, legal3dUrl, shot3dUrl, gamespecUrl, assetforgeCatalogUrl, assetforgeAttributionUrl } from '../src/asset-urls';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

describe('asset-paths：URL → 磁盘白名单解析', () => {
  it('2D runtime / 3D games / bundles / legal / shots 都能解析到真实文件', () => {
    const runtime = resolveAssetFile(REPO_ROOT, runtime2dUrl('engines/2d/apps/studio/public/runtimes/2048.js'));
    expect(runtime).toBe(path.join(REPO_ROOT, 'engines', '2d', 'apps', 'studio', 'public', 'runtimes', '2048.js'));
    expect(existsSync(runtime!)).toBe(true);

    const index = resolveAssetFile(REPO_ROOT, games3dUrl('lane-runner', 'index.html'));
    expect(index).toBe(path.join(REPO_ROOT, 'engines', '3d', 'apps', 'lane-runner', 'dist', 'index.html'));
    expect(existsSync(index!)).toBe(true);

    const manifest = resolveAssetFile(REPO_ROOT, bundle3dUrl('lane-runner', 'manifest.json'));
    expect(existsSync(manifest!)).toBe(true);

    const license = resolveAssetFile(REPO_ROOT, legal3dUrl('LICENSE'));
    expect(existsSync(license!)).toBe(true);

    const shot = resolveAssetFile(REPO_ROOT, shot3dUrl('lane-runner'));
    expect(existsSync(shot!)).toBe(true);
  });

  it('拒绝路径穿越、未知前缀与非白名单文件', () => {
    expect(resolveAssetFile(REPO_ROOT, '/forge-assets/2d/runtimes/..%2f..%2f..%2fpackage.json')).toBeNull();
    expect(resolveAssetFile(REPO_ROOT, '/forge-assets/2d/runtimes/../compose.ts')).toBeNull();
    expect(resolveAssetFile(REPO_ROOT, '/forge-assets/3d/games/lane-runner/..%2f..%2f..%2fpackage.json')).toBeNull();
    expect(resolveAssetFile(REPO_ROOT, '/forge-assets/3d/legal/package.json')).toBeNull();
    expect(resolveAssetFile(REPO_ROOT, '/forge-assets/2d/other/2048.js')).toBeNull();
    expect(resolveAssetFile(REPO_ROOT, '/somewhere/else')).toBeNull();
    expect(resolveAssetFile(REPO_ROOT, '/forge-assets/')).toBeNull();
  });

  it('异常编码返回 null 而不是抛错', () => {
    expect(resolveAssetFile(REPO_ROOT, '/forge-assets/2d/runtimes/%E0%A4%A')).toBeNull();
  });

  it('GameSpec 制作档案与素材工坊（catalog / ATTRIBUTION / 素材原文件）能解析到真实文件', () => {
    const spec2d = resolveAssetFile(REPO_ROOT, gamespecUrl('2d', '2048'));
    expect(spec2d).toBe(path.join(REPO_ROOT, 'gamespec', '2d', '2048.json'));
    expect(existsSync(spec2d!)).toBe(true);

    const spec3d = resolveAssetFile(REPO_ROOT, gamespecUrl('3d', 'lane-runner'));
    expect(existsSync(spec3d!)).toBe(true);

    const catalog = resolveAssetFile(REPO_ROOT, assetforgeCatalogUrl());
    expect(catalog).toBe(path.join(REPO_ROOT, 'assetforge', 'catalog.json'));
    expect(existsSync(catalog!)).toBe(true);

    const attribution = resolveAssetFile(REPO_ROOT, assetforgeAttributionUrl());
    expect(existsSync(attribution!)).toBe(true);

    const hero = resolveAssetFile(REPO_ROOT, '/forge-assets/assetforge/file/rogue3d/assets/models/hero.glb');
    expect(hero).toBe(path.join(REPO_ROOT, 'engines', '3d', 'apps', 'rogue3d', 'public', 'assets', 'models', 'hero.glb'));
    expect(existsSync(hero!)).toBe(true);

    const keyart2d = resolveAssetFile(REPO_ROOT, '/forge-assets/assetforge/file/2d/2048/keyart.webp');
    expect(keyart2d).toBe(path.join(REPO_ROOT, 'library', '2d', '2048', 'keyart.webp'));
    expect(existsSync(keyart2d!)).toBe(true);
  });

  it('拒绝 GameSpec / 素材工坊的越权访问', () => {
    expect(resolveAssetFile(REPO_ROOT, '/forge-assets/gamespec/3d/..%2f..%2fpackage.json')).toBeNull();
    expect(resolveAssetFile(REPO_ROOT, '/forge-assets/gamespec/../catalog.json')).toBeNull();
    expect(resolveAssetFile(REPO_ROOT, '/forge-assets/gamespec/4d/2048.json')).toBeNull();
    expect(resolveAssetFile(REPO_ROOT, '/forge-assets/gamespec/2d/2048.json/extra')).toBeNull();
    expect(resolveAssetFile(REPO_ROOT, '/forge-assets/assetforge/README.md')).toBeNull();
    expect(resolveAssetFile(REPO_ROOT, '/forge-assets/assetforge/file/rogue3d/..%2f..%2f..%2fpackage.json')).toBeNull();
    expect(resolveAssetFile(REPO_ROOT, '/forge-assets/assetforge/file/rogue3d/../../../../forge/package.json')).toBeNull();
    expect(resolveAssetFile(REPO_ROOT, '/forge-assets/assetforge/file/rogue3d')).toBeNull();
    expect(resolveAssetFile(REPO_ROOT, '/forge-assets/assetforge/file/..%2f../package.json')).toBeNull();
    expect(resolveAssetFile(REPO_ROOT, '/forge-assets/assetforge/file/2d/2048/..%2f..%2f..%2fpackage.json')).toBeNull();
    expect(resolveAssetFile(REPO_ROOT, '/forge-assets/assetforge/file/2d/2048')).toBeNull();
    expect(resolveAssetFile(REPO_ROOT, '/forge-assets/assetforge/file/2d')).toBeNull();
  });
});
