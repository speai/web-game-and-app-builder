// 0.16.0 视觉升级：运行时共享贴图绑定。
// 背景：diorama / sokoban3d 的多模型共用少量 1024² 主题贴图，若每块 GLB 各嵌一份贴图体积会翻数倍；
// 由 export.py 设 G3D_EXPORT_IMAGE_FORMAT=NONE 导出「纯几何 + 材质名」GLB，app 启动后一次性加载共享基色 / 法线贴图，
// 再按材质名把 map / normalMap（以及需要的 emissiveMap）挂到每个 GLB 的材质上（克隆体共享同一材质，无需重复绑定）。
import {
  MeshStandardMaterial,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
  type Material,
  type Object3D,
} from 'three';
import type { LoadedGlb } from './assets.js';

export interface SharedTextureMaterialBinding {
  /** glTF 里的材质名（Blender mat_textured 的第一个参数） */
  material: string;
  /** 基色贴图文件名（相对 baseUrl），如 tex-diorama-grass.jpg */
  file: string;
  /** 是否同时加载 <file 去扩展名>-normal.jpg 作为 normalMap */
  normal?: boolean;
  /** 需要自发光贴图时填 emissiveIntensity（无图导出会丢掉 emission 贴图，由运行时恢复） */
  emissive?: number;
}

export interface SharedTextureSet {
  /** 释放本组共享贴图（app destroy 时调用，避免 Studio 预览反复挂载累积 WebGL 纹理） */
  dispose(): void;
}

async function loadImageTexture(url: string, colorSpace: 'srgb' | 'linear'): Promise<Texture> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`shared texture fetch failed: ${url} (${res.status})`);
  const blob = await res.blob();
  const bitmap = await createImageBitmap(blob);
  const tex = new Texture(bitmap);
  // glTF UV 约定（与 GLTFLoader 载入内嵌贴图时一致：不翻转 Y，v=0 在图片顶部）
  tex.flipY = false;
  tex.colorSpace = colorSpace === 'srgb' ? SRGBColorSpace : NoColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export async function applySharedTextures(
  assets: Iterable<LoadedGlb>,
  bindings: readonly SharedTextureMaterialBinding[],
  baseUrl = './assets/textures/',
): Promise<SharedTextureSet> {
  const basePromises = new Map<string, Promise<Texture>>();
  const normalPromises = new Map<string, Promise<Texture>>();
  const created: Texture[] = [];
  const load = (file: string, normal: boolean): Promise<Texture> => {
    const cache = normal ? normalPromises : basePromises;
    const key = normal ? file.replace(/\.jpg$/i, '-normal.jpg') : file;
    let p = cache.get(file);
    if (!p) {
      p = loadImageTexture(baseUrl + key, normal ? 'linear' : 'srgb');
      cache.set(file, p);
      p.then((t) => created.push(t)).catch(() => {});
    }
    return p;
  };
  const jobs: Promise<unknown>[] = [];
  for (const b of bindings) {
    jobs.push(load(b.file, false));
    if (b.normal) jobs.push(load(b.file, true));
  }
  await Promise.all(jobs);
  // 任一贴图失败时释放已加载的，避免半初始化泄漏
  let failed = false;
  const settle = async (m: Map<string, Promise<Texture>>): Promise<Map<string, Texture>> => {
    const out = new Map<string, Texture>();
    for (const [k, p] of m) {
      try {
        out.set(k, await p);
      } catch {
        failed = true;
      }
    }
    return out;
  };
  const baseTex = await settle(basePromises);
  const normalTex = await settle(normalPromises);
  if (failed) {
    for (const t of created) t.dispose();
    throw new Error('shared texture load failed');
  }
  const byMaterial = new Map(bindings.map((b) => [b.material, b]));
  const patched = new Set<Material>();
  const patchMaterial = (mat: Material): void => {
    if (patched.has(mat)) return;
    const b = byMaterial.get(mat.name);
    if (!b || !(mat instanceof MeshStandardMaterial)) return;
    const base = baseTex.get(b.file) ?? null;
    mat.map = base;
    if (b.emissive !== undefined) {
      mat.emissiveMap = base;
      mat.emissive.setRGB(1, 1, 1);
      mat.emissiveIntensity = b.emissive;
    }
    if (b.normal) {
      mat.normalMap = normalTex.get(b.file) ?? null;
      mat.normalScale.set(1, 1);
    }
    mat.needsUpdate = true;
    patched.add(mat);
  };
  const visit = (o: Object3D): void => {
    const mesh = o as Object3D & { isMesh?: boolean; material?: Material | Material[] };
    if (mesh.isMesh && mesh.material) {
      if (Array.isArray(mesh.material)) for (const m of mesh.material) patchMaterial(m);
      else patchMaterial(mesh.material);
    }
    for (const c of o.children) visit(c);
  };
  for (const a of assets) visit(a.scene);
  return {
    dispose(): void {
      for (const t of created) {
        t.dispose();
        const img = t.image as ImageBitmap | null;
        if (img && typeof img.close === 'function') img.close();
      }
      created.length = 0;
    },
  };
}