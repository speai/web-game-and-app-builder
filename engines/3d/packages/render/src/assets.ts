// 资产加载器：GLB（GLTFLoader + MeshoptDecoder + KTX2Loader 扩展）+ KTX2 贴图 + 批量预加载进度。

import {
  SRGBColorSpace,
  type AnimationClip,
  type Group,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { LoadingManager } from 'three';

export interface AssetLoader3DOptions {
  /** 传 renderer 才能调用 KTX2Loader.detectSupport 选择最优压缩格式；不传也能加载未压缩 KTX2 */
  renderer?: WebGLRenderer;
  /** basis_transcoder.js / wasm 所在目录，默认 '/basis/' */
  ktx2TranscoderPath?: string;
}

export interface PreloadTask {
  id: string;
  url: string;
  type: 'glb' | 'ktx2';
}

export interface PreloadProgress {
  loaded: number;
  total: number;
  ratio: number;
  currentId: string;
}

export interface LoadedGlb {
  id: string;
  url: string;
  scene: Group;
  animations: AnimationClip[];
}

export type LoadedAsset = LoadedGlb | Texture;

export interface Ktx2TextureOptions {
  colorSpace?: 'srgb' | 'linear';
  flipY?: boolean;
}

export function computePreloadProgress(loaded: number, total: number, currentId = ''): PreloadProgress {
  const safeTotal = Math.max(0, total);
  const safeLoaded = Math.max(0, Math.min(safeTotal, loaded));
  return {
    loaded: safeLoaded,
    total: safeTotal,
    ratio: safeTotal === 0 ? 1 : safeLoaded / safeTotal,
    currentId,
  };
}

function idFromUrl(url: string): string {
  const clean = url.split(/[?#]/)[0] ?? url;
  const parts = clean.split('/');
  return parts[parts.length - 1] || clean;
}

export class AssetLoader3D {
  readonly manager: LoadingManager;
  readonly gltfLoader: GLTFLoader;
  readonly ktx2Loader: KTX2Loader;
  private disposed = false;

  constructor(options: AssetLoader3DOptions = {}) {
    this.manager = new LoadingManager();
    this.gltfLoader = new GLTFLoader(this.manager);
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);
    this.ktx2Loader = new KTX2Loader(this.manager).setTranscoderPath(options.ktx2TranscoderPath ?? '/basis/');
    if (options.renderer) this.ktx2Loader.detectSupport(options.renderer);
    this.gltfLoader.setKTX2Loader(this.ktx2Loader);
  }

  async loadGlb(url: string, id?: string): Promise<LoadedGlb> {
    if (this.disposed) throw new Error('AssetLoader3D is disposed');
    const gltf = await this.gltfLoader.loadAsync(url);
    return {
      id: id ?? idFromUrl(url),
      url,
      scene: gltf.scene,
      animations: gltf.animations ?? [],
    };
  }

  async loadKtx2Texture(url: string, options: Ktx2TextureOptions = {}): Promise<Texture> {
    if (this.disposed) throw new Error('AssetLoader3D is disposed');
    const texture = await this.ktx2Loader.loadAsync(url);
    texture.colorSpace = options.colorSpace === 'linear' ? '' : SRGBColorSpace;
    texture.flipY = options.flipY ?? true;
    texture.needsUpdate = true;
    return texture;
  }

  /** 顺序预加载（先单并发跑稳，避免移动端同时解码多个大包），每完成一项回调一次进度 */
  async preload(
    tasks: readonly PreloadTask[],
    onProgress?: (progress: PreloadProgress) => void,
  ): Promise<Map<string, LoadedAsset>> {
    const results = new Map<string, LoadedAsset>();
    const total = tasks.length;
    onProgress?.(computePreloadProgress(0, total, tasks[0]?.id ?? ''));
    let loaded = 0;
    for (const task of tasks) {
      let asset: LoadedAsset;
      if (task.type === 'glb') {
        asset = await this.loadGlb(task.url, task.id);
      } else {
        asset = await this.loadKtx2Texture(task.url);
      }
      results.set(task.id, asset);
      loaded += 1;
      onProgress?.(computePreloadProgress(loaded, total, task.id));
    }
    return results;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    try {
      // three 0.188 的 KTX2Loader.dispose() 假设转码 worker 已初始化；只用未压缩 KTX2 时 workerPool 仍为 null，会抛 TypeError
      this.ktx2Loader.dispose();
    } catch {
      // 未初始化转码器时无需释放 worker，静默忽略
    }
  }
}