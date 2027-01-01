import { describe, expect, it } from 'vitest';
import {
  AdditiveBlending,
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
} from 'three';
import {
  InstancedPool,
  SkyDome,
  createGlowPlane,
  createGlowTexture,
  createSkyDome,
  extractMeshTemplate,
  setGlowColor,
  setGlowOpacity,
} from '@games3d/render';

describe('render · SkyDome', () => {
  it('构造渐变天穹：BackSide 球体 + 关闭雾/深度写入 + 初始颜色写入 uniform', () => {
    const sky = new SkyDome({ top: 0x070b18, horizon: 0x3a1c6e, bottom: 0x2b1b4d, sun: 0xff9a3d });
    expect(sky.mesh.name).toBe('SkyDome');
    expect(sky.material.side).toBe(1); // BackSide
    expect(sky.material.depthWrite).toBe(false);
    expect(sky.material.fog).toBe(false);
    const u = sky.material.uniforms;
    expect((u.uTop?.value as { getHexString(): string }).getHexString()).toBe('070b18');
    expect((u.uHorizon?.value as { getHexString(): string }).getHexString()).toBe('3a1c6e');
    expect((u.uSunDir?.value as { length(): number }).length()).toBeCloseTo(1, 5);
    expect(sky.mesh.frustumCulled).toBe(false);
    sky.dispose();
  });

  it('setColors 可逐帧更新天穹颜色与太阳方向（主题过渡）', () => {
    const sky = createSkyDome({ top: 0x000000, horizon: 0x000000, bottom: 0x000000, sun: 0xffffff });
    sky.setColors({ top: 0x2a1220, horizon: 0xff7a3c, bottom: 0x6b2a1a, sun: 0xffd27a, sunDir: [0, 0.2, -1], sunSharpness: 800, glowStrength: 1.3 });
    const u = sky.material.uniforms;
    expect((u.uTop?.value as { getHexString(): string }).getHexString()).toBe('2a1220');
    expect((u.uHorizon?.value as { getHexString(): string }).getHexString()).toBe('ff7a3c');
    expect(u.uSunSharpness?.value).toBe(800);
    expect(u.uGlowStrength?.value).toBe(1.3);
    const dir = u.uSunDir?.value as { x: number; y: number; z: number };
    expect(dir.y).toBeCloseTo(0.2 / Math.hypot(0.2, 1), 5);
    expect(dir.z).toBeLessThan(-0.9);
    expect(sky.currentColors.top).toBe(0x2a1220);
    sky.dispose();
  });
});

describe('render · 发光贴片', () => {
  it('径向渐变纹理：中心不透明、边缘透明、四角 alpha 为 0', () => {
    const tex = createGlowTexture(32);
    expect(tex.image.width).toBe(32);
    const data = (tex.image.data as Uint8Array);
    const a = (x: number, y: number): number => data[(y * 32 + x) * 4 + 3] ?? 255;
    expect(a(15, 15)).toBeGreaterThan(200);
    expect(a(0, 0)).toBe(0);
    expect(a(31, 31)).toBe(0);
  });

  it('glow plane：加法混合、不写深度、贴地朝向、可调颜色与透明度', () => {
    const plane = createGlowPlane({ color: 0x38e8ff, width: 3, depth: 5, opacity: 0.4 });
    const mat = plane.material as MeshBasicMaterial;
    expect(mat.blending).toBe(AdditiveBlending);
    expect(mat.depthWrite).toBe(false);
    expect(mat.opacity).toBe(0.4);
    expect(mat.color.getHexString()).toBe('38e8ff');
    expect(plane.rotation.x).toBeCloseTo(-Math.PI / 2, 6);
    setGlowColor(plane, 0xff4fa3);
    setGlowOpacity(plane, 0.9);
    expect(mat.color.getHexString()).toBe('ff4fa3');
    expect(mat.opacity).toBe(0.9);
    setGlowOpacity(plane, 5);
    expect(mat.opacity).toBe(1);
    plane.geometry.dispose();
    mat.dispose();
  });
});

describe('render · extractMeshTemplate 与 InstancedPool 多材质', () => {
  it('从 Group 子树里找到首个 Mesh 的 geometry / material', () => {
    const group = new Group();
    const geo = new BoxGeometry(1, 1, 1);
    const mat = new MeshStandardMaterial();
    const mesh = new Mesh(geo, mat);
    mesh.name = 'Body';
    group.add(new Group(), mesh);
    const tpl = extractMeshTemplate(group);
    expect(tpl?.name).toBe('Body');
    expect(tpl?.geometry).toBe(geo);
    expect(tpl?.material).toBe(mat);
    expect(extractMeshTemplate(new Group())).toBeNull();
    geo.dispose();
    mat.dispose();
  });

  it('InstancedPool 支持材质数组（多材质 GLB 如双色金币）', () => {
    const geo = new BoxGeometry(1, 1, 1);
    const m1 = new MeshBasicMaterial();
    const m2 = new MeshBasicMaterial();
    const pool = new InstancedPool({ capacity: 4, geometry: geo, material: [m1, m2] });
    expect(Array.isArray(pool.mesh.material)).toBe(true);
    const idx = pool.acquire();
    expect(idx).not.toBeNull();
    pool.setTransform(idx as number, { position: [1, 2, -3], rotationY: 0.5, scale: 1.2 });
    pool.commit();
    expect(pool.activeCount()).toBe(1);
    expect(pool.release(idx as number)).toBe(true);
    expect(pool.activeCount()).toBe(0);
    pool.dispose();
    geo.dispose();
    m1.dispose();
    m2.dispose();
  });
});