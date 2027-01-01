// 0.17.0 画质 2.0：场景氛围贴片助手（大地面 / 云海 / 天际线 / 背景墙）。
// 背景：很多俯视 / 侧视场景的主体（棋盘、沙盘、球场）只占画面中间，四周是纯色背景；
// 这里提供按 URL 加载贴图的平面助手（支持平铺、法线、透明、自发光式 unlit），
// 让各旗舰用现成的 1024² 主题贴图或程序化氛围贴图铺出地面 / 云海 / 天际线，而不必为每个场景重建 GLB。
// 只依赖 three；app 不能直接 import three，所以统一从 @games3d/render 导出。

import {
  AdditiveBlending,
  DoubleSide,
  FrontSide,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
  type Blending,
  type ColorRepresentation,
  type Material,
} from 'three';

export interface TexturedPlaneOptions {
  /** 贴图 URL（相对页面，如 ./assets/textures/tex-garden-meadow.jpg） */
  url: string;
  /** 平面宽度（局部 X） */
  width: number;
  /** 平面高度（局部 Y；水平地面时即纵深） */
  height: number;
  /** 水平平铺次数（默认 1） */
  repeatX?: number;
  /** 垂直平铺次数（默认 1） */
  repeatY?: number;
  /** 叠加染色（默认白色） */
  color?: ColorRepresentation;
  /** 不透明度（默认 1；<1 时自动 transparent=true） */
  opacity?: number;
  roughness?: number;
  metalness?: number;
  /** true 用 MeshBasicMaterial（不受光照，适合天际线 / 云海背景）；默认 false 受光 */
  unlit?: boolean;
  transparent?: boolean;
  depthWrite?: boolean;
  doubleSided?: boolean;
  /** 是否受场景雾影响（默认 true；远景背景墙通常设 false） */
  fog?: boolean;
  /** 是否参与色调映射（默认 true；HDR 感背景可设 false） */
  toneMapped?: boolean;
  /** 旋转（弧度）；默认 rotationX = -π/2 即水平地面 */
  rotationX?: number;
  rotationY?: number;
  rotationZ?: number;
  position?: readonly [number, number, number];
  /** 可选法线贴图 URL（仅受光材质生效） */
  normalUrl?: string;
  normalScale?: number;
  blending?: 'normal' | 'additive';
  /** 受光平面是否接收阴影（默认 true） */
  receiveShadow?: boolean;
  name?: string;
}

export interface TexturedPlaneHandle {
  mesh: Mesh;
  texture: Texture;
  normalTexture: Texture | null;
  /** 运行时改染色（主题切换） */
  setColor(color: ColorRepresentation): void;
  /** 运行时改不透明度 */
  setOpacity(opacity: number): void;
  /** 释放几何 / 材质 / 贴图（app destroy 时调用） */
  dispose(): void;
}

type PlaneMaterial = MeshBasicMaterial | MeshStandardMaterial;

async function loadPlaneTexture(url: string, repeatX: number, repeatY: number, srgb: boolean): Promise<Texture> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`textured plane fetch failed: ${url} (${res.status})`);
  const blob = await res.blob();
  const bitmap = await createImageBitmap(blob);
  const tex = new Texture(bitmap);
  // PlaneGeometry 使用标准 UV（v=0 在底），因此贴图保持默认 flipY=true
  tex.flipY = true;
  tex.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(Math.max(0.01, repeatX), Math.max(0.01, repeatY));
  tex.needsUpdate = true;
  return tex;
}

/**
 * 创建一块带贴图的平面（地面 / 云海 / 天际线背景墙）。
 * 任一贴图加载失败会释放已加载资源并抛错，调用方按启动失败处理。
 */
export async function createTexturedPlane(options: TexturedPlaneOptions): Promise<TexturedPlaneHandle> {
  const repeatX = options.repeatX ?? 1;
  const repeatY = options.repeatY ?? 1;
  let texture: Texture | null = null;
  let normalTexture: Texture | null = null;
  try {
    texture = await loadPlaneTexture(options.url, repeatX, repeatY, true);
    if (options.normalUrl && !options.unlit) {
      normalTexture = await loadPlaneTexture(options.normalUrl, repeatX, repeatY, false);
    }
  } catch (err) {
    texture?.dispose();
    normalTexture?.dispose();
    throw err;
  }
  const geometry = new PlaneGeometry(options.width, options.height);
  const transparent = options.transparent ?? (options.opacity !== undefined && options.opacity < 1);
  const blending: Blending | undefined = options.blending === 'additive' ? AdditiveBlending : undefined;
  const side = options.doubleSided ? DoubleSide : FrontSide;
  let material: PlaneMaterial;
  if (options.unlit) {
    material = new MeshBasicMaterial({
      name: `${options.name ?? 'TexturedPlane'}Material`,
      map: texture,
      color: options.color ?? 0xffffff,
      transparent,
      opacity: options.opacity ?? 1,
      depthWrite: options.depthWrite ?? !transparent,
      side,
      fog: options.fog ?? true,
      toneMapped: options.toneMapped ?? true,
      blending,
    });
  } else {
    material = new MeshStandardMaterial({
      name: `${options.name ?? 'TexturedPlane'}Material`,
      map: texture,
      color: options.color ?? 0xffffff,
      roughness: options.roughness ?? 0.8,
      metalness: options.metalness ?? 0,
      transparent,
      opacity: options.opacity ?? 1,
      depthWrite: options.depthWrite ?? !transparent,
      side,
      fog: options.fog ?? true,
      blending,
    });
    if (normalTexture) {
      material.normalMap = normalTexture;
      const ns = options.normalScale ?? 1;
      material.normalScale.set(ns, ns);
    }
  }
  const mesh = new Mesh(geometry, material) as unknown as Mesh;
  mesh.name = options.name ?? 'TexturedPlane';
  mesh.rotation.set(options.rotationX ?? -Math.PI / 2, options.rotationY ?? 0, options.rotationZ ?? 0);
  if (options.position) mesh.position.set(options.position[0], options.position[1], options.position[2]);
  mesh.castShadow = false;
  mesh.receiveShadow = options.receiveShadow ?? !options.unlit;
  mesh.frustumCulled = false;

  const handle: TexturedPlaneHandle = {
    mesh,
    texture,
    normalTexture,
    setColor(color: ColorRepresentation): void {
      material.color.set(color);
    },
    setOpacity(opacity: number): void {
      material.opacity = Math.max(0, Math.min(1, opacity));
      const trans = opacity < 1;
      if (trans !== material.transparent) {
        material.transparent = trans;
        material.depthWrite = !trans;
        material.needsUpdate = true;
      }
    },
    dispose(): void {
      geometry.dispose();
      material.dispose();
      texture?.dispose();
      normalTexture?.dispose();
      const img = texture?.image as ImageBitmap | null | undefined;
      if (img && typeof img.close === 'function') img.close();
      const nimg = normalTexture?.image as ImageBitmap | null | undefined;
      if (nimg && typeof nimg.close === 'function') nimg.close();
    },
  };
  return handle;
}