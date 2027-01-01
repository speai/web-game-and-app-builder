import type { AssetSource } from './types';

/** 浏览器侧资源源：按 /forge-assets/... 相对同源 fetch。 */
export function createFetchSource(fetchImpl: typeof fetch = fetch): AssetSource {
  return {
    async fetchBytes(url: string): Promise<Uint8Array> {
      const res = await fetchImpl(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`加载失败 ${url}（HTTP ${res.status}）`);
      return new Uint8Array(await res.arrayBuffer());
    },
    async fetchText(url: string): Promise<string> {
      const res = await fetchImpl(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`加载失败 ${url}（HTTP ${res.status}）`);
      return res.text();
    },
  };
}
