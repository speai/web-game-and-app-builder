// Stage3D：3D 渲染舞台门面。
// 负责：WebGLRenderer（ACES / sRGB / PCFSoft 阴影）、Scene、PerspectiveCamera、环境 IBL、三盏灯、画质三档、
// 外观基线（6 主题 × 4 调色预设）、后处理链开关、相机机位、FrameBox 适配、renderer.info 统计、资源登记与释放。
// 不负责：游戏循环（core.GameLoop3D 驱动）、玩法、资产制作（Blender / ComfyUI 管线）。

import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  EquirectangularReflectionMapping,
  FogExp2,
  HemisphereLight,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  type Object3D,
  type WebGLRenderTarget,
} from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { STUDIO_HDRI_BASE64 } from './env/studio-hdri.js';
import {
  computeFrameBox,
  type FrameBox,
  type SafeArea,
} from './frame-box.js';
import {
  computeCameraPose,
  DEFAULT_RIGS,
  type CameraPose,
  type CameraRigKey,
  type RigConfig,
  type RigSubjectState,
} from './camera-rigs.js';
import {
  QUALITY_PRESETS,
  QualityGovernor,
  resolveQuality,
  type HardwareHints,
  type QualityKey,
  type QualityPreset,
  type QualitySetting,
} from './quality.js';
import { getLook, type Look, type StylePackKey, type ThemeKey } from './looks.js';
import { PostFxChain, type PostFxState, type TiltShiftOptions } from './postfx.js';
import { TrackedResources, type ResourceCounts } from './tracked.js';

export interface AtmosphereOptions {
  /** 场景背景色（无天穹时的兜底色） */
  background?: number | string;
  fogColor?: number | string;
  fogDensity?: number;
  exposure?: number;
  environmentIntensity?: number;
  hemi?: { sky?: number | string; ground?: number | string; intensity?: number };
  key?: { color?: number | string; intensity?: number; position?: readonly [number, number, number] };
  rim?: { color?: number | string; intensity?: number; position?: readonly [number, number, number] };
  /** 运行时 Bloom 覆盖（主题过渡时逐帧插值后覆盖 StylePack 默认值）；只在后处理链启用 Bloom 时生效 */
  bloom?: { strength?: number; radius?: number; threshold?: number };
}

export interface Stage3DOptions {
  canvas: HTMLCanvasElement;
  /** CSS 像素尺寸；缺省用 canvas.clientWidth / clientHeight（再缺省 800×450） */
  width?: number;
  height?: number;
  quality?: QualitySetting;
  qualityHints?: HardwareHints;
  theme?: ThemeKey;
  stylePack?: StylePackKey;
  rig?: CameraRigKey | RigConfig;
  safeArea?: Partial<SafeArea>;
  reducedMotion?: boolean;
  /** 截图 / 调试读取画布像素时需要 true；正常游戏保持 false */
  preserveDrawingBuffer?: boolean;
  /** 固定 DPR（测试 / 截图用）；缺省读 devicePixelRatio 并按档位上限钳制 */
  pixelRatio?: number;
  /** 环境光 IBL 来源：默认 'studio'（Blender Cycles 渲染的影棚 HDRI 2.0，加载完成后替换 RoomEnvironment 兜底）；'room' 保留旧内置环境 */
  environment?: 'studio' | 'room';
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

export interface StageStats {
  quality: QualityKey;
  width: number;
  height: number;
  dpr: number;
  postfx: boolean;
  postfxState: PostFxState;
  calls: number;
  triangles: number;
  points: number;
  geometries: number;
  textures: number;
  programs: number;
  frameMs: number;
  tracked: ResourceCounts;
  contextLost: boolean;
  /** 当前生效的环境光 IBL：'room' = RoomEnvironment 兜底，'studio-2' = Blender 影棚 HDRI 2.0 */
  env: 'room' | 'studio-2';
}

const _projV = new Vector3();

export class Stage3D {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: WebGLRenderer;
  readonly scene: Scene;
  readonly camera: PerspectiveCamera;
  readonly tracked: TrackedResources;
  readonly lights: {
    hemi: HemisphereLight;
    key: DirectionalLight;
    rim: DirectionalLight;
  };

  private qualityKey: QualityKey;
  private qualitySetting: QualitySetting;
  private readonly qualityHints: HardwareHints;
  private preset: QualityPreset;
  private look: Look;
  private rig: RigConfig;
  private governor: QualityGovernor;
  private postFx: PostFxChain | null = null;
  /** 运行时 Bloom 覆盖（setAtmosphere 写入；重建后处理链后自动重放） */
  private readonly bloomOverride: { strength?: number; radius?: number; threshold?: number } = {};
  /** 移轴景深覆盖（diorama 专用；重建后处理链后自动重放） */
  private readonly tiltOverride: { enabled: boolean; opts: TiltShiftOptions } = { enabled: false, opts: {} };
  private envTarget: WebGLRenderTarget | null = null;
  private envSource: 'room' | 'studio-2' = 'room';
  private readonly envMode: 'studio' | 'room';
  private envGeneration = 0;
  private envPromise: Promise<void> = Promise.resolve();
  private frameBox: FrameBox;
  private width: number;
  private height: number;
  private pixelRatioOverride: number | undefined;
  private dpr: number;
  private lastPose: CameraPose | null = null;
  private baseFovOverride: number | null = null;
  private lastSubject: RigSubjectState = { position: [0, 0, 0] };
  private lastStats: StageStats;
  private contextLost = false;
  private disposed = false;
  private readonly onContextLostCb: (() => void) | undefined;
  private readonly onContextRestoredCb: (() => void) | undefined;
  private readonly handleContextLost: (event: Event) => void;
  private readonly handleContextRestored: () => void;

  constructor(options: Stage3DOptions) {
    this.canvas = options.canvas;
    this.width = Math.max(1, options.width ?? options.canvas.clientWidth ?? 800);
    this.height = Math.max(1, options.height ?? options.canvas.clientHeight ?? 450);
    this.qualitySetting = options.quality ?? 'auto';
    this.qualityHints = options.qualityHints ?? {};
    this.envMode = options.environment ?? 'studio';
    this.qualityKey = resolveQuality(this.qualitySetting, this.qualityHints);
    this.preset = QUALITY_PRESETS[this.qualityKey];
    this.pixelRatioOverride = options.pixelRatio;
    const deviceDpr = options.pixelRatio ?? (typeof globalThis.devicePixelRatio === 'number' ? globalThis.devicePixelRatio : 1);
    this.dpr = Math.min(Math.max(deviceDpr, 1), this.preset.dprMax);
    this.look = getLook(options.theme ?? 'midnight', options.stylePack ?? 'natural');
    this.rig = this.normalizeRig(options.rig ?? 'follow');
    this.frameBox = computeFrameBox({ width: this.width, height: this.height, safe: options.safeArea });
    this.tracked = new TrackedResources();
    this.governor = new QualityGovernor(this.qualityKey);
    this.onContextLostCb = options.onContextLost;
    this.onContextRestoredCb = options.onContextRestored;

    this.renderer = new WebGLRenderer({
      canvas: options.canvas,
      antialias: true,
      alpha: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: options.preserveDrawingBuffer ?? false,
    });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    // EffectComposer 内部每个 pass 都会调用 renderer.render()；默认 autoReset 会把 info 冲成最后一个全屏 pass 的数字。
    // 关掉 autoReset，由 Stage3D.render() 在帧首手动 reset，collectStats 才能拿到整帧（场景 + 后处理）的真实 calls / triangles。
    this.renderer.info.autoReset = false;

    this.scene = new Scene();
    this.scene.name = 'Stage3DScene';
    this.scene.fog = new FogExp2(this.look.style.fog.color, this.look.style.fog.density);
    this.scene.background = new Color(this.look.style.background);

    this.camera = new PerspectiveCamera(50, this.frameBox.aspect, 0.1, 200);
    this.camera.name = 'Stage3DCamera';

    this.lights = {
      hemi: new HemisphereLight(0xffffff, 0x444444, 1),
      key: new DirectionalLight(0xffffff, 1),
      rim: new DirectionalLight(0xffffff, 1),
    };
    this.lights.key.castShadow = true;
    this.lights.key.shadow.camera.near = 0.5;
    this.lights.key.shadow.camera.far = 60;
    this.lights.key.shadow.camera.left = -14;
    this.lights.key.shadow.camera.right = 14;
    this.lights.key.shadow.camera.top = 14;
    this.lights.key.shadow.camera.bottom = -14;
    this.lights.key.shadow.bias = -0.0004;
    this.lights.key.shadow.normalBias = 0.025;
    this.scene.add(this.lights.hemi, this.lights.key, this.lights.key.target, this.lights.rim, this.lights.rim.target);
    this.lights.rim.target.position.set(0, 0, 0);

    this.setupEnvironment();
    this.applyLookToScene();
    this.applyPresetToRenderer();
    this.resize(this.width, this.height, options.safeArea);
    // 首帧就必须走完整后处理链（ultra: SSAO + Bloom + SMAA）；否则初始帧会退化成直出画面
    this.rebuildPostFx();
    this.updateCamera(this.lastSubject, 0);

    this.handleContextLost = (event: Event) => {
      event.preventDefault();
      this.contextLost = true;
      this.onContextLostCb?.();
    };
    this.handleContextRestored = () => {
      this.contextLost = false;
      this.setupEnvironment();
      this.applyLookToScene();
      this.applyPresetToRenderer();
      this.rebuildPostFx();
      this.onContextRestoredCb?.();
    };
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

    this.lastStats = this.collectStats(0);
  }

  private normalizeRig(rig: CameraRigKey | RigConfig): RigConfig {
    if (typeof rig === 'string') return DEFAULT_RIGS[rig];
    return rig;
  }

  private setupEnvironment(): void {
    if (this.envTarget) {
      this.scene.environment = null;
      this.envTarget.dispose();
      this.envTarget = null;
    }
    const pmrem = new PMREMGenerator(this.renderer);
    const envScene = new RoomEnvironment();
    const target = pmrem.fromScene(envScene, 0.04);
    this.envTarget = target;
    this.tracked.trackRenderTarget(target);
    this.tracked.trackTexture(target.texture);
    this.scene.environment = target.texture;
    (envScene as unknown as { dispose?: () => void }).dispose?.();
    pmrem.dispose();
    this.envSource = 'room';
    const gen = ++this.envGeneration;
    if (this.envMode === 'studio') {
      this.envPromise = this.envPromise
        .then(() => this.applyStudioHdri(gen))
        .catch((err: unknown) => {
          console.warn('[Stage3D] 影棚 HDRI 2.0 加载失败，保留 RoomEnvironment 兜底：', err);
        });
    }
  }

  /** 影棚 IBL 2.0：解码内嵌的 Blender Cycles 渲染 equirect HDR → PMREM → 替换兜底环境（失败时静默保留 RoomEnvironment） */
  private async applyStudioHdri(gen: number): Promise<void> {
    if (this.disposed || gen !== this.envGeneration) return;
    const bin = atob(STUDIO_HDRI_BASE64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const hdr = new HDRLoader().createDataTexture(bytes.buffer);
    hdr.mapping = EquirectangularReflectionMapping;
    hdr.needsUpdate = true;
    const pmrem = new PMREMGenerator(this.renderer);
    let target: WebGLRenderTarget;
    try {
      target = pmrem.fromEquirectangular(hdr);
    } finally {
      pmrem.dispose();
      hdr.dispose();
    }
    if (this.disposed || gen !== this.envGeneration) {
      target.dispose();
      return;
    }
    if (this.envTarget) {
      this.scene.environment = null;
      this.envTarget.dispose();
    }
    this.envTarget = target;
    this.tracked.trackRenderTarget(target);
    this.tracked.trackTexture(target.texture);
    this.scene.environment = target.texture;
    this.envSource = 'studio-2';
  }

  /** 等到当前环境光 IBL（影棚 HDRI 2.0 或兜底 RoomEnvironment）就绪；截图 / 探针可选 await */
  get environmentReady(): Promise<void> {
    return this.envPromise;
  }

  private applyLookToScene(): void {
    const style = this.look.style;
    this.renderer.toneMappingExposure = style.exposure;
    this.scene.environmentIntensity = style.environmentIntensity;
    if (this.scene.background instanceof Color) this.scene.background.setHex(style.background);
    else this.scene.background = new Color(style.background);
    const fog = this.scene.fog;
    if (fog instanceof FogExp2) {
      fog.color.setHex(style.fog.color);
      fog.density = style.fog.density;
    }
    this.lights.hemi.color.setHex(style.hemiLight.sky);
    this.lights.hemi.groundColor.setHex(style.hemiLight.ground);
    this.lights.hemi.intensity = style.hemiLight.intensity;
    this.lights.key.color.setHex(style.keyLight.color);
    this.lights.key.intensity = style.keyLight.intensity;
    this.lights.key.position.set(...style.keyLight.position);
    this.lights.rim.color.setHex(style.rimLight.color);
    this.lights.rim.intensity = style.rimLight.intensity;
    this.lights.rim.position.set(...style.rimLight.position);
    this.postFx?.applyLook(this.look);
  }

  private applyPresetToRenderer(): void {
    const preset = this.preset;
    this.renderer.shadowMap.enabled = preset.shadowMapEnabled;
    const shadow = this.lights.key.shadow;
    if (shadow.mapSize.x !== preset.shadowMapSize) {
      shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      if (shadow.map) {
        shadow.map.dispose();
        shadow.map = null;
      }
    }
  }

  private rebuildPostFx(): void {
    if (this.postFx) {
      this.postFx.dispose();
      this.postFx = null;
    }
    if (!this.preset.postfx.ssao && !this.preset.postfx.bloom && !this.preset.postfx.smaa) {
      return;
    }
    const chain = new PostFxChain(this.renderer, this.scene, this.camera, this.width, this.height, this.dpr);
    chain.configure(this.preset, this.look);
    this.postFx = chain;
    this.applyBloomOverride();
    this.applyTiltOverride();
  }

  /** 运行时开关移轴景深（diorama 的 photo / tiltShift 选项）；不改变其余旗舰的后处理 flags */
  setTiltShift(enabled: boolean, opts: TiltShiftOptions = {}): void {
    this.tiltOverride.enabled = !!enabled;
    this.tiltOverride.opts = { ...opts };
    this.applyTiltOverride();
  }

  private applyTiltOverride(): void {
    if (!this.postFx) return;
    this.postFx.setTiltShift(this.tiltOverride.enabled, this.tiltOverride.opts);
  }

  get quality(): QualityKey {
    return this.qualityKey;
  }

  get qualityPreset(): QualityPreset {
    return this.preset;
  }

  get currentLook(): Look {
    return this.look;
  }

  get currentRig(): RigConfig {
    return this.rig;
  }

  get box(): FrameBox {
    return this.frameBox;
  }

  get isContextLost(): boolean {
    return this.contextLost;
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  /** 切画质（三档 / auto）；重建后处理链、阴影贴图与 DPR，重置降级计数 */
  setQuality(setting: QualitySetting): QualityKey {
    if (this.disposed) return this.qualityKey;
    this.qualitySetting = setting;
    const key = resolveQuality(setting, this.qualityHints);
    this.qualityKey = key;
    this.preset = QUALITY_PRESETS[key];
    this.governor.reset(key);
    this.applyDpr();
    this.applyPresetToRenderer();
    this.rebuildPostFx();
    this.resize(this.width, this.height);
    return key;
  }

  /** 喂一帧耗时（毫秒）给帧率守卫；若触发自动降档会切档并返回新档位 */
  reportFrameMs(frameMs: number): QualityKey {
    const before = this.qualityKey;
    const sampled = this.governor.sample(frameMs);
    if (sampled !== before) this.setQuality(sampled);
    return this.qualityKey;
  }

  /** 切外观基线：6 套 UI 主题 × 4 套 3D 调色预设 */
  setLook(theme: ThemeKey, stylePack: StylePackKey): Look {
    this.look = getLook(theme, stylePack);
    this.applyLookToScene();
    return this.look;
  }

  /** 切相机机位（名称或自定义配置） */
  setRig(rig: CameraRigKey | RigConfig): void {
    this.rig = this.normalizeRig(rig);
    this.lastPose = null;
    this.updateCamera(this.lastSubject, 0);
  }

  /** 推进相机姿态；dtMs=0 时直接贴到目标姿态（无平滑） */
  updateCamera(subject: RigSubjectState, dtMs = 1000 / 60): CameraPose {
    this.lastSubject = subject;
    const pose = computeCameraPose(this.rig, subject, dtMs, this.lastPose ?? undefined);
    this.lastPose = pose;
    this.camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
    this.camera.up.set(pose.up[0], pose.up[1], pose.up[2]);
    this.camera.lookAt(pose.target[0], pose.target[1], pose.target[2]);
    const fov = this.baseFovOverride ?? pose.fov;
    if (this.camera.fov !== fov) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    return pose;
  }

  /**
   * 运行时覆盖相机 FOV（速度感 / 疾风冲刺推近）；传 null 恢复为机位自带 FOV。
   * 与 setRig 独立，不重置相机平滑状态。
   */
  setBaseFov(fov: number | null): void {
    const clamped = fov === null ? null : Math.max(20, Math.min(120, fov));
    if (this.baseFovOverride === clamped) return;
    this.baseFovOverride = clamped;
    const target = clamped ?? this.lastPose?.fov ?? this.rig.fov ?? 60;
    if (this.camera.fov !== target) {
      this.camera.fov = target;
      this.camera.updateProjectionMatrix();
    }
  }

  /** 把世界坐标投影到视口 CSS 像素（左上原点）；ndcZ 超出 [-1,1] 视作不可见。供取景探针 / HUD 锚点使用 */
  projectToView(x: number, y: number, z: number): { x: number; y: number; ndcX: number; ndcY: number; ndcZ: number; visible: boolean } {
    this.camera.updateMatrixWorld();
    _projV.set(x, y, z).project(this.camera);
    const ndcX = _projV.x;
    const ndcY = _projV.y;
    const ndcZ = _projV.z;
    return {
      x: ((ndcX + 1) / 2) * this.width,
      y: ((1 - ndcY) / 2) * this.height,
      ndcX,
      ndcY,
      ndcZ,
      visible: ndcZ >= -1 && ndcZ <= 1,
    };
  }

  /** 运行时氛围覆盖：背景 / 雾 / 曝光 / 环境强度 / 三盏灯（主题过渡由 app 逐帧插值后调用） */
  setAtmosphere(atmosphere: AtmosphereOptions): void {
    if (atmosphere.background !== undefined) {
      if (this.scene.background instanceof Color) this.scene.background.set(atmosphere.background);
      else this.scene.background = new Color(atmosphere.background);
    }
    if (this.scene.fog instanceof FogExp2) {
      if (atmosphere.fogColor !== undefined) this.scene.fog.color.set(atmosphere.fogColor);
      if (atmosphere.fogDensity !== undefined) this.scene.fog.density = Math.max(0, atmosphere.fogDensity);
    }
    if (atmosphere.exposure !== undefined) this.renderer.toneMappingExposure = Math.max(0.1, atmosphere.exposure);
    if (atmosphere.environmentIntensity !== undefined) this.scene.environmentIntensity = Math.max(0, atmosphere.environmentIntensity);
    if (atmosphere.hemi) {
      if (atmosphere.hemi.sky !== undefined) this.lights.hemi.color.set(atmosphere.hemi.sky);
      if (atmosphere.hemi.ground !== undefined) this.lights.hemi.groundColor.set(atmosphere.hemi.ground);
      if (atmosphere.hemi.intensity !== undefined) this.lights.hemi.intensity = atmosphere.hemi.intensity;
    }
    if (atmosphere.key) {
      if (atmosphere.key.color !== undefined) this.lights.key.color.set(atmosphere.key.color);
      if (atmosphere.key.intensity !== undefined) this.lights.key.intensity = atmosphere.key.intensity;
      if (atmosphere.key.position) this.lights.key.position.set(...atmosphere.key.position);
    }
    if (atmosphere.rim) {
      if (atmosphere.rim.color !== undefined) this.lights.rim.color.set(atmosphere.rim.color);
      if (atmosphere.rim.intensity !== undefined) this.lights.rim.intensity = atmosphere.rim.intensity;
      if (atmosphere.rim.position) this.lights.rim.position.set(...atmosphere.rim.position);
    }
    if (atmosphere.bloom) {
      if (atmosphere.bloom.strength !== undefined) this.bloomOverride.strength = atmosphere.bloom.strength;
      if (atmosphere.bloom.radius !== undefined) this.bloomOverride.radius = atmosphere.bloom.radius;
      if (atmosphere.bloom.threshold !== undefined) this.bloomOverride.threshold = atmosphere.bloom.threshold;
      this.applyBloomOverride();
    }
  }

  /** 把运行时 Bloom 覆盖写到当前后处理链（没有链 / 未启用 Bloom 时静默跳过） */
  private applyBloomOverride(): void {
    const pass = this.postFx?.bloomPass;
    if (!pass) return;
    if (this.bloomOverride.strength !== undefined) pass.strength = this.bloomOverride.strength;
    if (this.bloomOverride.radius !== undefined) pass.radius = this.bloomOverride.radius;
    if (this.bloomOverride.threshold !== undefined) pass.threshold = this.bloomOverride.threshold;
  }

  private applyDpr(): void {
    const deviceDpr = this.pixelRatioOverride ?? (typeof globalThis.devicePixelRatio === 'number' ? globalThis.devicePixelRatio : 1);
    this.dpr = Math.min(Math.max(deviceDpr, 1), this.preset.dprMax);
  }

  /** 调整视口（CSS 像素）+ 安全区；同步 renderer / 相机宽高比 / 后处理链 / FrameBox */
  resize(width: number, height: number, safeArea?: Partial<SafeArea>): FrameBox {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.frameBox = computeFrameBox({ width: this.width, height: this.height, safe: safeArea ?? this.frameBox.safe });
    this.applyDpr();
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.width, this.height, false);
    this.camera.aspect = this.frameBox.aspect;
    this.camera.updateProjectionMatrix();
    this.postFx?.setSize(this.width, this.height, this.dpr);
    return this.frameBox;
  }

  /** 登记一个 Object3D 子树的几何 / 材质到 TrackedResources（dispose 时统一释放） */
  track<T extends Object3D>(object: T): T {
    this.tracked.trackObject3D(object);
    return object;
  }

  /** 登记一个纹理（例如 AssetLoader3D.loadKtx2Texture 的返回值） */
  trackTexture<T extends Parameters<TrackedResources['trackTexture']>[0]>(texture: T): T {
    return this.tracked.trackTexture(texture);
  }

  /** 渲染一帧；返回 renderer.info 可读统计。smooth 档直接渲染，ultra / high 走 EffectComposer 后处理链 */
  render(dtMs = 1000 / 60): StageStats {
    if (this.disposed || this.contextLost) {
      void dtMs;
      return this.lastStats;
    }
    const start = typeof performance !== 'undefined' ? performance.now() : 0;
    this.renderer.info.reset();
    if (this.postFx && this.postFx.active) {
      this.postFx.render(Math.max(0, dtMs) / 1000);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    const elapsed = typeof performance !== 'undefined' ? performance.now() - start : 0;
    this.lastStats = this.collectStats(elapsed);
    return this.lastStats;
  }

  private collectStats(frameMs: number): StageStats {
    const info = this.renderer.info;
    return {
      quality: this.qualityKey,
      width: this.width,
      height: this.height,
      dpr: this.dpr,
      postfx: this.postFx?.active ?? false,
      postfxState: this.postFx?.state ?? {
        active: false,
        flags: { ssao: false, bloom: false, smaa: false },
        passes: 0,
        bloom: {
          strength: this.look.style.bloom.strength,
          radius: this.look.style.bloom.radius,
          threshold: this.look.style.bloom.threshold,
        },
      },
      calls: info.render.calls,
      triangles: info.render.triangles,
      points: info.render.points,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs?.length ?? 0,
      frameMs,
      tracked: this.tracked.counts(),
      contextLost: this.contextLost,
      env: this.envSource,
    };
  }

  getStats(): StageStats {
    return this.lastStats;
  }

  /** 释放后处理链、所有登记资源、渲染器；移除 canvas 事件监听 */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost, false);
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored, false);
    this.postFx?.dispose();
    this.postFx = null;
    this.envGeneration += 1;
    this.scene.environment = null;
    this.envTarget = null;
    this.tracked.disposeAll();
    this.renderer.dispose();
  }
}

export function createStage3D(options: Stage3DOptions): Stage3D {
  return new Stage3D(options);
}