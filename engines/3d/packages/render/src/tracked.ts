// 资源计数与释放：所有几何 / 材质 / 纹理 / 渲染目标在创建时登记，dispose 后计数回落。
// 监听 three 对象自身的 'dispose' 事件：手动 dispose 也会同步更新计数；disposeAll 负责兜底清空。

import type { BufferGeometry, Material, Object3D, Texture, WebGLRenderTarget } from 'three';

export type ResourceKind = 'geometry' | 'material' | 'texture' | 'renderTarget';

export interface ResourceCounts {
  geometry: number;
  material: number;
  texture: number;
  renderTarget: number;
  total: number;
}

interface Trackable {
  dispose(): void;
  addEventListener(type: 'dispose', listener: () => void): void;
}

export class TrackedResources {
  private readonly sets: Record<ResourceKind, Set<object>> = {
    geometry: new Set<object>(),
    material: new Set<object>(),
    texture: new Set<object>(),
    renderTarget: new Set<object>(),
  };
  private disposed = false;

  private add(kind: ResourceKind, resource: object): void {
    const set = this.sets[kind];
    if (set.has(resource)) return;
    set.add(resource);
    const trackable = resource as unknown as Trackable;
    trackable.addEventListener('dispose', () => {
      set.delete(resource);
    });
  }

  trackGeometry<T extends BufferGeometry>(geometry: T): T {
    this.add('geometry', geometry);
    return geometry;
  }

  trackMaterial<T extends Material>(material: T): T {
    this.add('material', material);
    return material;
  }

  trackTexture<T extends Texture>(texture: T): T {
    this.add('texture', texture);
    return texture;
  }

  trackRenderTarget<T extends WebGLRenderTarget>(target: T): T {
    this.add('renderTarget', target);
    return target;
  }

  /** 递归登记一个 Object3D 子树里的几何与材质（不处理纹理，纹理请显式 trackTexture） */
  trackObject3D(root: Object3D): Object3D {
    root.traverse((object) => {
      const mesh = object as unknown as { geometry?: BufferGeometry; material?: Material | Material[] };
      if (mesh.geometry) this.trackGeometry(mesh.geometry);
      if (Array.isArray(mesh.material)) {
        for (const material of mesh.material) this.trackMaterial(material);
      } else if (mesh.material) {
        this.trackMaterial(mesh.material);
      }
    });
    return root;
  }

  counts(): ResourceCounts {
    const geometry = this.sets.geometry.size;
    const material = this.sets.material.size;
    const texture = this.sets.texture.size;
    const renderTarget = this.sets.renderTarget.size;
    return { geometry, material, texture, renderTarget, total: geometry + material + texture + renderTarget };
  }

  /** 释放所有仍登记的资源并清空；返回释放后的计数（应为全 0） */
  disposeAll(): ResourceCounts {
    const snapshot: Array<[ResourceKind, object[]]> = [
      ['geometry', [...this.sets.geometry]],
      ['material', [...this.sets.material]],
      ['texture', [...this.sets.texture]],
      ['renderTarget', [...this.sets.renderTarget]],
    ];
    for (const [kind, items] of snapshot) {
      for (const item of items) {
        try {
          (item as unknown as Trackable).dispose();
        } catch {
          // 单个资源 dispose 失败不阻塞其余资源释放
        }
      }
      this.sets[kind].clear();
    }
    this.disposed = true;
    return this.counts();
  }

  get isDisposed(): boolean {
    return this.disposed;
  }
}