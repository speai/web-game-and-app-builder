// 天穹（渐变天空 + 太阳光晕）与发光贴片（加法混合光池）：只依赖 three，供 app 通过 @games3d/render 使用。
// 注意：app 不能直接 import three（compliance D 段），所有 three 能力都从这里导出。

import {
  AdditiveBlending,
  BackSide,
  Color,
  DataTexture,
  DoubleSide,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  PlaneGeometry,
  RGBAFormat,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
  type Texture,
} from 'three';

export type ColorLike = number | string;

// ---------------------------------------------------------------------------
// SkyDome：自绘渐变天穹（天顶 → 地平 → 底部）+ 地平线太阳光晕，随主题平滑过渡
// ---------------------------------------------------------------------------

export interface SkyColors {
  /** 天顶颜色 */
  top: ColorLike;
  /** 地平线颜色 */
  horizon: ColorLike;
  /** 天底（地平线以下）颜色 */
  bottom: ColorLike;
  /** 太阳 / 光晕颜色 */
  sun: ColorLike;
  /** 太阳方向（世界空间，单位向量方向，默认略高于地平线、正前方 -Z） */
  sunDir?: readonly [number, number, number];
  /** 太阳圆盘大小（越大圆盘越小），默认 1200 */
  sunSharpness?: number;
  /** 光晕强度，默认 1 */
  glowStrength?: number;
  /** 星空强度 0..1（默认 0 关；夜晚 / 黄昏主题开启） */
  stars?: number;
  /** 地平线云带强度 0..1（默认 0 关；白天 / 黄昏主题开启） */
  clouds?: number;
  /** 云带颜色，默认 #ffffff */
  cloudColor?: ColorLike;
}

const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uBottom;
uniform vec3 uSun;
uniform vec3 uSunDir;
uniform float uSunSharpness;
uniform float uGlowStrength;
uniform float uStars;
uniform float uClouds;
uniform vec3 uCloudColor;
varying vec3 vDir;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(11.7, 5.3);
    a *= 0.5;
  }
  return s;
}

void main() {
  vec3 dir = normalize(vDir);
  float h = dir.y;
  vec3 col;
  if (h >= 0.0) {
    float t = pow(smoothstep(0.0, 0.62, h), 0.75);
    col = mix(uHorizon, uTop, t);
  } else {
    float t = smoothstep(0.0, -0.55, h);
    col = mix(uHorizon, uBottom, t);
  }
  vec3 sunNorm = normalize(uSunDir);
  float sd = max(dot(dir, sunNorm), 0.0);
  // 大范围地平线光晕 + 太阳附近强光晕 + 太阳圆盘
  // 0.17.0 画质 2.0：收窄大范围光晕（pow 6→10、权重 0.42→0.22），避免逆光主题整片天空被落日染成灰粉、盖掉星空与云带
  float wide = pow(sd, 10.0) * 0.22;
  float tight = pow(sd, 80.0) * 0.5;
  // 让光晕贴近地平线更明显
  float horizonBand = exp(-abs(h) * 7.0) * pow(sd, 4.0) * 0.24;
  float disc = smoothstep(1.0 - 1.0 / uSunSharpness, 1.0 - 0.35 / uSunSharpness, sd) * 0.9;
  if (h > 0.0) {
    // 云带 2.0：地平线上方的柔云层（由天顶角度投影 + 多层 fbm 噪声，受太阳方向染色）
    if (uClouds > 0.001) {
      vec2 cuv = dir.xz / max(h + 0.22, 0.06) * 0.75;
      float n = fbm(cuv + vec2(0.0, 3.1)) * 0.65 + fbm(cuv * 2.1 + vec2(7.3, 1.9)) * 0.35;
      float band = smoothstep(0.01, 0.14, h) * (1.0 - smoothstep(0.5, 0.95, h) * 0.6);
      float cl = smoothstep(0.5, 0.76, n) * band * uClouds;
      vec3 ccol = uCloudColor * (0.82 + 0.38 * pow(sd, 4.0));
      col = mix(col, ccol, clamp(cl, 0.0, 0.82));
    }
    // 星空 2.0：两层确定性星点（角坐标网格哈希，带轻微闪烁），只在地平线以上
    if (uStars > 0.001) {
      vec2 suv = vec2(atan(dir.z, dir.x), asin(clamp(dir.y, -1.0, 1.0))) * 57.29578;
      vec2 g = suv * 0.42;
      vec2 id = floor(g);
      vec2 f = fract(g) - 0.5;
      float h1 = hash21(id);
      vec2 off = (vec2(hash21(id + vec2(3.17, 1.31)), hash21(id + vec2(7.31, 4.13))) - 0.5) * 0.55;
      float star = smoothstep(0.075, 0.0, length(f - off)) * step(0.86, h1);
      vec2 g2 = suv * 0.95 + 13.0;
      vec2 id2 = floor(g2);
      vec2 f2 = fract(g2) - 0.5;
      float h2 = hash21(id2 + vec2(1.7, 9.2));
      vec2 off2 = (vec2(hash21(id2 + vec2(2.3, 5.4)), hash21(id2 + vec2(6.1, 8.8))) - 0.5) * 0.5;
      float star2 = smoothstep(0.06, 0.0, length(f2 - off2)) * step(0.92, h2);
      float fade = smoothstep(0.03, 0.28, h);
      float twinkle = 0.68 + 0.32 * sin(suv.x * 3.0 + h1 * 40.0);
      col += vec3(0.85, 0.92, 1.0) * (star * (0.55 + 0.45 * h1) + star2 * 0.5 * (0.5 + 0.5 * h2)) * uStars * fade * twinkle;
    }
  }
  col += uSun * (wide + tight + horizonBand + disc) * uGlowStrength;
  // 8bit 抖动去除大面积渐变色带
  col += (hash21(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}
`;

function toColor(value: ColorLike): Color {
  return new Color(value);
}

export class SkyDome {
  readonly mesh: Mesh;
  readonly material: ShaderMaterial;
  readonly radius: number;
  private colors: SkyColors;

  constructor(colors: SkyColors, radius = 140) {
    this.colors = { ...colors };
    this.radius = radius;
    const geometry = new SphereGeometry(radius, 32, 20);
    const sunDir = new Vector3(...(colors.sunDir ?? [0.12, 0.16, -1]));
    sunDir.normalize();
    this.material = new ShaderMaterial({
      name: 'SkyDomeMaterial',
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      uniforms: {
        uTop: { value: toColor(colors.top) },
        uHorizon: { value: toColor(colors.horizon) },
        uBottom: { value: toColor(colors.bottom) },
        uSun: { value: toColor(colors.sun) },
        uSunDir: { value: sunDir },
        uSunSharpness: { value: colors.sunSharpness ?? 1200 },
        uGlowStrength: { value: colors.glowStrength ?? 1 },
        uStars: { value: colors.stars ?? 0 },
        uClouds: { value: colors.clouds ?? 0 },
        uCloudColor: { value: toColor(colors.cloudColor ?? 0xffffff) },
      },
    });
    this.mesh = new Mesh(geometry, this.material);
    this.mesh.name = 'SkyDome';
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = true;
    this.mesh.renderOrder = -100;
  }

  get currentColors(): SkyColors {
    return { ...this.colors };
  }

  /** 更新天穹颜色（可每帧调用做主题平滑过渡） */
  setColors(colors: SkyColors): void {
    this.colors = { ...colors };
    const u = this.material.uniforms;
    (u.uTop?.value as Color).set(colors.top);
    (u.uHorizon?.value as Color).set(colors.horizon);
    (u.uBottom?.value as Color).set(colors.bottom);
    (u.uSun?.value as Color).set(colors.sun);
    if (colors.sunDir) {
      const sunDir = u.uSunDir?.value as Vector3;
      sunDir.set(colors.sunDir[0], colors.sunDir[1], colors.sunDir[2]).normalize();
    }
    if (colors.sunSharpness !== undefined && u.uSunSharpness) u.uSunSharpness.value = colors.sunSharpness;
    if (colors.glowStrength !== undefined && u.uGlowStrength) u.uGlowStrength.value = colors.glowStrength;
    if (u.uStars) u.uStars.value = colors.stars ?? 0;
    if (u.uClouds) u.uClouds.value = colors.clouds ?? 0;
    if (u.uCloudColor) (u.uCloudColor.value as Color).set(colors.cloudColor ?? 0xffffff);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

export function createSkyDome(colors: SkyColors, radius = 140): SkyDome {
  return new SkyDome(colors, radius);
}

// ---------------------------------------------------------------------------
// 发光贴片（径向渐变 DataTexture + 加法混合平面），用于地面霓虹光池 / 光晕
// ---------------------------------------------------------------------------

/** 生成一张径向渐变光斑纹理（中心 1 → 边缘 0，带平滑衰减） */
export function createGlowTexture(size = 128): DataTexture {
  const s = Math.max(8, Math.floor(size));
  const data = new Uint8Array(s * s * 4);
  const half = (s - 1) / 2;
  for (let y = 0; y < s; y += 1) {
    for (let x = 0; x < s; x += 1) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const r = Math.min(1, Math.hypot(dx, dy));
      const falloff = Math.pow(1 - r, 2.2);
      const i = (y * s + x) * 4;
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = Math.max(0, Math.min(255, Math.round(falloff * 255)));
    }
  }
  const texture = new DataTexture(data, s, s, RGBAFormat);
  texture.name = 'GlowTexture';
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export interface GlowPlaneOptions {
  color?: ColorLike;
  width?: number;
  depth?: number;
  opacity?: number;
  /** 自定义光斑纹理（默认新建一张 128² 径向渐变） */
  texture?: Texture;
  /** 是否双面可见（默认 true，贴地平面从上方看即可） */
  doubleSided?: boolean;
}

export function createGlowPlane(options: GlowPlaneOptions = {}): Mesh {
  const width = options.width ?? 4;
  const depth = options.depth ?? 6;
  const geometry = new PlaneGeometry(width, depth);
  const texture = options.texture ?? createGlowTexture(128);
  const material = new MeshBasicMaterial({
    name: 'GlowPlaneMaterial',
    map: texture,
    color: options.color ?? 0xffffff,
    transparent: true,
    opacity: options.opacity ?? 0.5,
    depthWrite: false,
    blending: AdditiveBlending,
    side: options.doubleSided === false ? undefined : DoubleSide,
    toneMapped: false,
    fog: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'GlowPlane';
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 5;
  mesh.frustumCulled = false;
  return mesh;
}

export function setGlowColor(mesh: Mesh, color: ColorLike): void {
  const material = mesh.material as MeshBasicMaterial;
  material.color.set(color);
}

export function setGlowOpacity(mesh: Mesh, opacity: number): void {
  const material = mesh.material as MeshBasicMaterial;
  material.opacity = Math.max(0, Math.min(1, opacity));
}

// ---------------------------------------------------------------------------
// 接触阴影（blob shadow）：径向渐变 alpha + 正常混合的深色贴地片，给不参与实时投影的主体一个落地点
// ---------------------------------------------------------------------------

export interface BlobShadowOptions {
  width?: number;
  depth?: number;
  opacity?: number;
  /** 自定义径向渐变纹理（默认新建一张 128²） */
  texture?: Texture;
  color?: ColorLike;
}

export function createBlobShadow(options: BlobShadowOptions = {}): Mesh {
  const geometry = new PlaneGeometry(options.width ?? 2, options.depth ?? 3);
  const texture = options.texture ?? createGlowTexture(128);
  const material = new MeshBasicMaterial({
    name: 'BlobShadowMaterial',
    map: texture,
    color: options.color ?? 0x000000,
    transparent: true,
    opacity: options.opacity ?? 0.5,
    depthWrite: false,
    blending: NormalBlending,
    side: DoubleSide,
    toneMapped: false,
    fog: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'BlobShadow';
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 4;
  mesh.frustumCulled = false;
  return mesh;
}

// ---------------------------------------------------------------------------
// 网格模板提取：从 GLB 场景里拿首个 Mesh 的 geometry / material（供 InstancedPool 使用）
// ---------------------------------------------------------------------------

export interface MeshTemplate {
  name: string;
  geometry: BufferGeometry;
  material: Material | Material[];
}

/** 找到 Object3D 子树里第一个 Mesh，返回可复用的 geometry 与 material（不复制、不释放） */
export function extractMeshTemplate(root: Object3D): MeshTemplate | null {
  let found: MeshTemplate | null = null;
  root.traverse((object) => {
    if (found) return;
    const mesh = object as unknown as { isMesh?: boolean; name?: string; geometry?: BufferGeometry; material?: Material | Material[] };
    if (mesh.isMesh && mesh.geometry && mesh.material) {
      found = {
        name: mesh.name || root.name || 'Mesh',
        geometry: mesh.geometry,
        material: mesh.material,
      };
    }
  });
  return found;
}