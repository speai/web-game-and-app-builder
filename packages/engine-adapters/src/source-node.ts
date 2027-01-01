import { readFile } from 'node:fs/promises';
import { resolveAssetFile } from './asset-paths';
import type { AssetSource } from './types';

/** Node 侧资源源（单测 / 未来本地编排服务用）：把 /forge-assets/... 直接映射到仓库磁盘。 */
export function createNodeSource(repoRoot: string): AssetSource {
  const load = async (url: string): Promise<Buffer> => {
    const file = resolveAssetFile(repoRoot, url);
    if (!file) throw new Error(`未知资源路径：${url}`);
    return readFile(file);
  };
  return {
    async fetchBytes(url: string): Promise<Uint8Array> {
      const buf = await load(url);
      return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    },
    async fetchText(url: string): Promise<string> {
      return (await load(url)).toString('utf8');
    },
  };
}
