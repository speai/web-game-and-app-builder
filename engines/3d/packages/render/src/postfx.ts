// 后处理链（docs/02 §1.3）：RenderPass → 屏幕空间 AO → UnrealBloomPass → [TiltShiftPass] → SMAAPass → OutputPass。
// TiltShiftPass 为 0.13.0 自研低成本移轴模糊 Pass（diorama 专用，默认 enabled=false，其余旗舰不受影响）。
//
// 关于 GTAO 的实情：three 0.188 的 WebGL 后处理 addons 里没有 GTAOPass / SSAOPass（官方已把 GTAO / SSAO 迁到
// WebGPURenderer + TSL 的 GTAONode / SSAONode）。本项目 0.2.0 继续用 WebGLRenderer，所以这里提供自研的
// ScreenSpaceAOPass（读取 RenderPass 的深度纹理做 12 采样深度 SSAO）占住 GTAO 槽位；它是可开关、可 dispose 的真实 Pass。
// 0.3.0 起再按观感调半径 / 强度 / 采样数，或评估 WebGPU 路线（见 docs/09 D-018）。

import {
  DepthTexture,
  HalfFloatType,
  LinearFilter,
  ShaderMaterial,
  UniformsUtils,
  Vector2,
  WebGLRenderTarget,
  type IUniform,
  type PerspectiveCamera,
  type Scene,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { QualityPreset } from './quality.js';
import type { Look } from './looks.js';

const SSAO_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SSAO_FRAGMENT = /* glsl */ `
uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform vec2 uResolution;
uniform float uCameraNear;
uniform float uCameraFar;
uniform float uRadius;
uniform float uIntensity;
uniform float uBias;
varying vec2 vUv;

float viewDistance(float depthSample) {
  // WebGL2 深度纹理采样值为 [0,1]；按透视投影反算正的视空间距离
  float ndc = depthSample * 2.0 - 1.0;
  return (2.0 * uCameraNear * uCameraFar) / (uCameraFar + uCameraNear - ndc * (uCameraFar - uCameraNear));
}

float hash12(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  float centerDepth = texture2D(tDepth, vUv).x;
  if (centerDepth >= 0.99999) {
    gl_FragColor = base;
    return;
  }
  float centerZ = viewDistance(centerDepth);
  float radiusPx = clamp((uRadius / max(centerZ, 0.25)) * uResolution.y * 0.45, 1.0, 64.0);
  vec2 texel = 1.0 / uResolution;
  float angle = hash12(vUv * uResolution) * 6.2831853;
  float occlusion = 0.0;
  const int SAMPLES = 12;
  for (int i = 0; i < SAMPLES; i++) {
    float fi = float(i);
    float ring = (fi + 1.0) / float(SAMPLES);
    float theta = angle + fi * 2.39996323;
    vec2 offset = vec2(cos(theta), sin(theta)) * ring * radiusPx * texel;
    float sampleDepth = texture2D(tDepth, vUv + offset).x;
    float sampleZ = viewDistance(sampleDepth);
    float delta = centerZ - sampleZ;
    if (delta > uBias) {
      float range = smoothstep(0.0, 1.0, uRadius / max(abs(delta), 0.0001));
      float fade = 1.0 - smoothstep(uRadius * 4.0, uRadius * 8.0, delta);
      occlusion += range * fade;
    }
  }
  float ao = 1.0 - clamp((occlusion / float(SAMPLES)) * uIntensity, 0.0, 0.72);
  gl_FragColor = vec4(base.rgb * ao, base.a);
}
`;

/** 自研深度 SSAO Pass（GTAO 槽位）；needsSwap=true，把结果写到 writeBuffer */
export class ScreenSpaceAOPass extends Pass {
  readonly material: ShaderMaterial;
  private readonly fsQuad: FullScreenQuad;
  private readonly camera: PerspectiveCamera;
  private readonly uniforms: {
    tDiffuse: IUniform<Texture | null>;
    tDepth: IUniform<Texture | null>;
    uResolution: IUniform<Vector2>;
    uCameraNear: IUniform<number>;
    uCameraFar: IUniform<number>;
    uRadius: IUniform<number>;
    uIntensity: IUniform<number>;
    uBias: IUniform<number>;
  };

  constructor(camera: PerspectiveCamera, width = 1, height = 1) {
    super();
    this.camera = camera;
    this.needsSwap = true;
    this.uniforms = {
      tDiffuse: { value: null },
      tDepth: { value: null },
      uResolution: { value: new Vector2(Math.max(1, width), Math.max(1, height)) },
      uCameraNear: { value: camera.near },
      uCameraFar: { value: camera.far },
      uRadius: { value: 0.5 },
      uIntensity: { value: 0.55 },
      uBias: { value: 0.05 },
    };
    this.material = new ShaderMaterial({
      name: 'ScreenSpaceAOMaterial',
      uniforms: UniformsUtils.clone(this.uniforms as unknown as Record<string, IUniform>),
      vertexShader: SSAO_VERTEX,
      fragmentShader: SSAO_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });
    // 用同一份引用，避免 clone 后 setSize / render 更新不到材质里的 uniform
    this.material.uniforms = this.uniforms as unknown as Record<string, IUniform>;
    this.fsQuad = new FullScreenQuad(this.material);
  }

  override setSize(width: number, height: number): void {
    this.uniforms.uResolution.value.set(Math.max(1, width), Math.max(1, height));
  }

  override render(
    renderer: WebGLRenderer,
    writeBuffer: WebGLRenderTarget,
    readBuffer: WebGLRenderTarget,
  ): void {
    this.uniforms.uCameraNear.value = this.camera.near;
    this.uniforms.uCameraFar.value = this.camera.far;
    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.tDepth.value = readBuffer.depthTexture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    if (this.clear) renderer.clear();
    this.fsQuad.render(renderer);
  }

  override dispose(): void {
    this.material.dispose();
    this.fsQuad.dispose();
  }
}

const TILT_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const TILT_FRAGMENT = /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec2 uResolution;
uniform float uFocus;
uniform float uBand;
uniform float uStrength;
varying vec2 vUv;

void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  // 离焦带越远，模糊半径越大（上下两条平滑渐变带，形成微缩模型的移轴观感）
  float dist = abs(vUv.y - uFocus) - uBand;
  float t = smoothstep(0.0, 0.42, dist);
  float radiusPx = t * t * uStrength * (uResolution.y / 1080.0) * 7.5;
  if (radiusPx < 0.35) {
    gl_FragColor = base;
    return;
  }
  vec2 texel = 1.0 / uResolution;
  vec3 acc = base.rgb;
  float wsum = 1.0;
  // 16 采样黄金角圆盘，半径分两圈（内圈收紧中枢，外圈拉出奶油般虚化）
  for (int i = 0; i < 16; i++) {
    float fi = float(i);
    float r = sqrt((fi + 0.5) / 16.0) * radiusPx;
    float theta = fi * 2.39996323;
    vec2 uv = vUv + vec2(cos(theta), sin(theta)) * r * texel;
    vec3 c = texture2D(tDiffuse, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
    float w = 1.0 - 0.45 * (r / max(radiusPx, 0.001));
    acc += c * w;
    wsum += w;
  }
  gl_FragColor = vec4(acc / wsum, base.a);
}
`;

export interface TiltShiftOptions {
  /** 清晰带中心（屏幕 v 坐标，0=底 1=顶），默认 0.56 */
  focus?: number;
  /** 清晰带半高（v 坐标），默认 0.12 */
  band?: number;
  /** 模糊强度倍率（按 1080p 物理像素标定），默认 1.0 */
  strength?: number;
}

/** 自研低成本移轴模糊 Pass（diorama 专用）：以清晰横带为中心、上下渐晕式高斯圆盘虚化 */
export class TiltShiftPass extends Pass {
  readonly material: ShaderMaterial;
  private readonly fsQuad: FullScreenQuad;
  private readonly uniforms: {
    tDiffuse: IUniform<Texture | null>;
    uResolution: IUniform<Vector2>;
    uFocus: IUniform<number>;
    uBand: IUniform<number>;
    uStrength: IUniform<number>;
  };

  constructor(width = 1, height = 1) {
    super();
    this.needsSwap = true;
    this.uniforms = {
      tDiffuse: { value: null },
      uResolution: { value: new Vector2(Math.max(1, width), Math.max(1, height)) },
      uFocus: { value: 0.56 },
      uBand: { value: 0.12 },
      uStrength: { value: 1.0 },
    };
    this.material = new ShaderMaterial({
      name: 'TiltShiftMaterial',
      uniforms: UniformsUtils.clone(this.uniforms as unknown as Record<string, IUniform>),
      vertexShader: TILT_VERTEX,
      fragmentShader: TILT_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });
    this.material.uniforms = this.uniforms as unknown as Record<string, IUniform>;
    this.fsQuad = new FullScreenQuad(this.material);
    this.enabled = false;
  }

  setOptions(opts: TiltShiftOptions = {}): void {
    if (opts.focus !== undefined) this.uniforms.uFocus.value = Math.max(0, Math.min(1, opts.focus));
    if (opts.band !== undefined) this.uniforms.uBand.value = Math.max(0.01, Math.min(0.45, opts.band));
    if (opts.strength !== undefined) this.uniforms.uStrength.value = Math.max(0, Math.min(3, opts.strength));
  }

  override setSize(width: number, height: number): void {
    this.uniforms.uResolution.value.set(Math.max(1, width), Math.max(1, height));
  }

  override render(
    renderer: WebGLRenderer,
    writeBuffer: WebGLRenderTarget,
    readBuffer: WebGLRenderTarget,
  ): void {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    if (this.clear) renderer.clear();
    this.fsQuad.render(renderer);
  }

  override dispose(): void {
    this.material.dispose();
    this.fsQuad.dispose();
  }
}

const GRADE_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const GRADE_FRAGMENT = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uVignette;
uniform float uSaturation;
uniform float uContrast;
uniform float uAspect;
varying vec2 vUv;

void main() {
  vec4 base = texture2D(tDiffuse, vUv);
  vec3 c = base.rgb;
  // 饱和度：在线性空间围绕亮度做适度提升，让糖果 / 霓虹 / 草地色彩更饱满
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(luma), c, uSaturation);
  // 对比度：线性空间围绕中灰 0.18 轻推，避免高光死白与暗部死黑
  c = max(vec3(0.0), (c - vec3(0.18)) * uContrast + vec3(0.18));
  // 电影暗角：按屏幕宽高比校正的柔和椭圆衰减，中心 1 边缘 (1 - uVignette)
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float r = length(p) / (0.5 * sqrt(uAspect * uAspect + 1.0));
  float vig = 1.0 - uVignette * smoothstep(0.35, 1.0, r);
  c *= vig;
  gl_FragColor = vec4(c, base.a);
}
`;

export interface GradeOptions {
  /** 暗角强度 0..0.6，默认 0.2 */
  vignette?: number;
  /** 饱和度倍率，默认 1.06 */
  saturation?: number;
  /** 对比度倍率，默认 1.04 */
  contrast?: number;
}

/** 0.17.0 画质 2.0：轻量电影调色 Pass（饱和度 + 对比度 + 宽高比校正暗角），在 Bloom 后、SMAA 前执行 */
export class GradePass extends Pass {
  readonly material: ShaderMaterial;
  private readonly fsQuad: FullScreenQuad;
  private readonly uniforms: {
    tDiffuse: IUniform<Texture | null>;
    uVignette: IUniform<number>;
    uSaturation: IUniform<number>;
    uContrast: IUniform<number>;
    uAspect: IUniform<number>;
  };

  constructor(width = 1, height = 1) {
    super();
    this.needsSwap = true;
    this.uniforms = {
      tDiffuse: { value: null },
      uVignette: { value: 0.2 },
      uSaturation: { value: 1.06 },
      uContrast: { value: 1.04 },
      uAspect: { value: Math.max(1, width) / Math.max(1, height) },
    };
    this.material = new ShaderMaterial({
      name: 'GradeMaterial',
      uniforms: UniformsUtils.clone(this.uniforms as unknown as Record<string, IUniform>),
      vertexShader: GRADE_VERTEX,
      fragmentShader: GRADE_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });
    this.material.uniforms = this.uniforms as unknown as Record<string, IUniform>;
    this.fsQuad = new FullScreenQuad(this.material);
  }

  setOptions(opts: GradeOptions = {}): void {
    if (opts.vignette !== undefined) this.uniforms.uVignette.value = Math.max(0, Math.min(0.6, opts.vignette));
    if (opts.saturation !== undefined) this.uniforms.uSaturation.value = Math.max(0, Math.min(1.5, opts.saturation));
    if (opts.contrast !== undefined) this.uniforms.uContrast.value = Math.max(0.8, Math.min(1.3, opts.contrast));
  }

  override setSize(width: number, height: number): void {
    this.uniforms.uAspect.value = Math.max(1, width) / Math.max(1, height);
  }

  override render(
    renderer: WebGLRenderer,
    writeBuffer: WebGLRenderTarget,
    readBuffer: WebGLRenderTarget,
  ): void {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    if (this.clear) renderer.clear();
    this.fsQuad.render(renderer);
  }

  override dispose(): void {
    this.material.dispose();
    this.fsQuad.dispose();
  }
}

export interface PostFxFlags {
  ssao: boolean;
  bloom: boolean;
  smaa: boolean;
  /** 移轴景深（仅 diorama 显式开启时出现；其余旗舰保持缺省不写入） */
  dof?: boolean;
}

export interface PostFxState {
  active: boolean;
  flags: PostFxFlags;
  passes: number;
  bloom: { strength: number; radius: number; threshold: number };
}

export class PostFxChain {
  readonly composer: EffectComposer;
  readonly renderPass: RenderPass;
  readonly ssaoPass: ScreenSpaceAOPass;
  readonly bloomPass: UnrealBloomPass;
  readonly tiltShiftPass: TiltShiftPass;
  readonly gradePass: GradePass;
  readonly smaaPass: SMAAPass;
  readonly outputPass: OutputPass;
  readonly renderTarget: WebGLRenderTarget;
  readonly depthTexture: DepthTexture;
  private flags: PostFxFlags = { ssao: true, bloom: true, smaa: true };
  private dofEnabled = false;
  private width: number;
  private height: number;
  private pixelRatio: number;
  private readonly camera: PerspectiveCamera;

  constructor(
    renderer: WebGLRenderer,
    scene: Scene,
    camera: PerspectiveCamera,
    width: number,
    height: number,
    pixelRatio: number,
  ) {
    this.camera = camera;
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.pixelRatio = pixelRatio;
    this.renderTarget = new WebGLRenderTarget(1, 1, {
      type: HalfFloatType,
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      depthBuffer: true,
    });
    this.depthTexture = new DepthTexture(1, 1);
    this.renderTarget.depthTexture = this.depthTexture;

    this.composer = new EffectComposer(renderer, this.renderTarget);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(this.width, this.height);

    this.renderPass = new RenderPass(scene, camera);
    this.ssaoPass = new ScreenSpaceAOPass(camera, this.width * pixelRatio, this.height * pixelRatio);
    this.bloomPass = new UnrealBloomPass(new Vector2(this.width, this.height), 0.4, 0.5, 0.8);
    this.tiltShiftPass = new TiltShiftPass(this.width * pixelRatio, this.height * pixelRatio);
    this.gradePass = new GradePass(this.width * pixelRatio, this.height * pixelRatio);
    this.smaaPass = new SMAAPass();
    this.outputPass = new OutputPass();

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.ssaoPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.tiltShiftPass);
    this.composer.addPass(this.gradePass);
    this.composer.addPass(this.smaaPass);
    this.composer.addPass(this.outputPass);
  }

  get active(): boolean {
    return this.flags.ssao || this.flags.bloom || this.flags.smaa || this.dofEnabled;
  }

  /** 开启 / 关闭移轴景深（仅重建后处理链前调用或调用后立即重放；Stage3D.setTiltShift 负责持久化） */
  setTiltShift(enabled: boolean, opts: TiltShiftOptions = {}): void {
    this.dofEnabled = !!enabled;
    this.tiltShiftPass.enabled = this.dofEnabled;
    this.tiltShiftPass.setOptions(opts);
  }

  get state(): PostFxState {
    return {
      active: this.active,
      flags: this.dofEnabled ? { ...this.flags, dof: true } : { ...this.flags },
      passes: this.composer.passes.length,
      bloom: {
        strength: this.bloomPass.strength,
        radius: this.bloomPass.radius,
        threshold: this.bloomPass.threshold,
      },
    };
  }

  configure(preset: QualityPreset, look?: Look): void {
    this.flags = { ...preset.postfx };
    this.ssaoPass.enabled = preset.postfx.ssao;
    this.bloomPass.enabled = preset.postfx.bloom;
    this.smaaPass.enabled = preset.postfx.smaa;
    this.gradePass.enabled = true;
    this.outputPass.enabled = true;
    if (look) this.applyLook(look);
  }

  applyLook(look: Look): void {
    this.bloomPass.strength = look.style.bloom.strength;
    this.bloomPass.radius = look.style.bloom.radius;
    this.bloomPass.threshold = look.style.bloom.threshold;
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.pixelRatio = pixelRatio;
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(this.width, this.height);
    // EffectComposer.setSize 会把物理像素尺寸传给每个 pass.setSize，但显式再对齐一次 SSAO 分辨率更稳
    this.ssaoPass.setSize(this.width * pixelRatio, this.height * pixelRatio);
    this.gradePass.setSize(this.width * pixelRatio, this.height * pixelRatio);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
  }

  render(deltaSeconds: number): void {
    this.composer.render(deltaSeconds);
  }

  dispose(): void {
    this.composer.removePass(this.ssaoPass);
    this.composer.removePass(this.tiltShiftPass);
    this.composer.removePass(this.gradePass);
    this.ssaoPass.dispose();
    this.tiltShiftPass.dispose();
    this.gradePass.dispose();
    this.bloomPass.dispose();
    this.smaaPass.dispose();
    this.outputPass.dispose();
    this.composer.dispose();
    this.depthTexture.dispose();
    this.renderTarget.dispose();
  }
}