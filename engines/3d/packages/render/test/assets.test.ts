import { describe, expect, it } from 'vitest';
import { AssetLoader3D, computePreloadProgress } from '@games3d/render';

describe('computePreloadProgress', () => {
  it('treats zero tasks as complete', () => {
    expect(computePreloadProgress(0, 0)).toEqual({ loaded: 0, total: 0, ratio: 1, currentId: '' });
  });

  it('computes ratios and clamps out-of-range inputs', () => {
    expect(computePreloadProgress(0, 4, 'a')).toEqual({ loaded: 0, total: 4, ratio: 0, currentId: 'a' });
    expect(computePreloadProgress(2, 4, 'b').ratio).toBe(0.5);
    expect(computePreloadProgress(9, 4).loaded).toBe(4);
    expect(computePreloadProgress(-3, 4).loaded).toBe(0);
    expect(computePreloadProgress(1, -2)).toEqual({ loaded: 0, total: 0, ratio: 1, currentId: '' });
  });
});

describe('AssetLoader3D', () => {
  it('constructs loaders with Meshopt and KTX2 wired in without a renderer', () => {
    const loader = new AssetLoader3D();
    expect(loader.gltfLoader).toBeDefined();
    expect(loader.ktx2Loader).toBeDefined();
    expect(loader.manager).toBeDefined();
    loader.dispose();
    expect(loader.ktx2Loader).toBeDefined();
  });

  it('preload with no tasks resolves an empty map and reports full progress once', async () => {
    const loader = new AssetLoader3D();
    const events: Array<{ loaded: number; total: number; ratio: number }> = [];
    const result = await loader.preload([], (progress) => events.push(progress));
    expect(result.size).toBe(0);
    expect(events).toEqual([{ loaded: 0, total: 0, ratio: 1, currentId: '' }]);
    loader.dispose();
  });

  it('rejects loads after dispose', async () => {
    const loader = new AssetLoader3D();
    loader.dispose();
    await expect(loader.loadGlb('/nope.glb')).rejects.toThrow('disposed');
    await expect(loader.loadKtx2Texture('/nope.ktx2')).rejects.toThrow('disposed');
  });
});