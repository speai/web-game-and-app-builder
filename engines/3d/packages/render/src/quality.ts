// 画质三档（docs/02 §1.4）：极致 ultra / 高清 high / 流畅 smooth。
// 规则：默认 auto 首选中 ultra、次选 high；smooth 只能手选或由运行期降级兜底；自动降级最多 2 次且不自动回升。

export type QualityKey = 'ultra' | 'high' | 'smooth';
export type QualitySetting = QualityKey | 'auto';

export interface PostFxPreset {
  /** 屏幕空间环境光遮蔽（three 0.188 WebGL 无内置 GTAOPass，用自研深度 SSAO Pass 占位，见 postfx.ts） */
  ssao: boolean;
  bloom: boolean;
  smaa: boolean;
}

export interface QualityPreset {
  key: QualityKey;
  label: string;
  dprMax: number;
  antialias: boolean;
  shadowMapSize: 1024 | 2048 | 4096;
  shadowMapEnabled: boolean;
  postfx: PostFxPreset;
  maxParticles: number;
}

export const QUALITY_ORDER: readonly QualityKey[] = ['ultra', 'high', 'smooth'];

export const QUALITY_PRESETS: Readonly<Record<QualityKey, QualityPreset>> = {
  ultra: {
    key: 'ultra',
    label: '极致',
    dprMax: 2.0,
    antialias: true,
    shadowMapSize: 4096,
    shadowMapEnabled: true,
    postfx: { ssao: true, bloom: true, smaa: true },
    maxParticles: 360,
  },
  high: {
    key: 'high',
    label: '高清',
    dprMax: 1.5,
    antialias: true,
    shadowMapSize: 2048,
    shadowMapEnabled: true,
    postfx: { ssao: false, bloom: true, smaa: true },
    maxParticles: 200,
  },
  smooth: {
    key: 'smooth',
    label: '流畅',
    dprMax: 1.0,
    antialias: true,
    shadowMapSize: 1024,
    // 0.4.0 实测定稿：smooth 关实时阴影（docs/02 §1.3「1024 或关实时阴影」），只留贴地接触阴影；
    // lane-runner 实测 draw calls 59 → 55，给低端兜底档留出余量（主角躯干 12 个 primitive 的阴影通道在 smooth 关闭）
    shadowMapEnabled: false,
    postfx: { ssao: false, bloom: false, smaa: false },
    maxParticles: 96,
  },
};

export const DEFAULT_QUALITY: QualitySetting = 'auto';

export interface HardwareHints {
  /** WEBGL_debug_renderer_info 的 renderer 字符串（不强求，拿不到就不传） */
  renderer?: string;
  /** navigator.deviceMemory（单位 GB，浏览器上限通常为 8） */
  deviceMemory?: number;
  /** navigator.hardwareConcurrency */
  hardwareConcurrency?: number;
}

/** 初始画质：auto 时首选 ultra，硬件明显不足落 high，绝不一开始就落 smooth */
export function selectInitialQuality(hints: HardwareHints = {}): QualityKey {
  const memory = hints.deviceMemory ?? 8;
  const cores = hints.hardwareConcurrency ?? 8;
  const gpu = (hints.renderer ?? '').toLowerCase();
  const software = /swiftshader|llvmpipe|software|basic render/.test(gpu);
  const weakGpu = /intel|mali|adreno [1-6]|powervr/.test(gpu);
  if (software) return 'high';
  if (memory < 4 || cores < 4) return 'high';
  if (weakGpu && memory < 6) return 'high';
  return 'ultra';
}

export function resolveQuality(setting: QualitySetting, hints: HardwareHints = {}): QualityKey {
  return setting === 'auto' ? selectInitialQuality(hints) : setting;
}

export function getQualityPreset(setting: QualitySetting, hints: HardwareHints = {}): QualityPreset {
  return QUALITY_PRESETS[resolveQuality(setting, hints)];
}

/** 往下一档；已经是 smooth 返回 null */
export function lowerQuality(key: QualityKey): QualityKey | null {
  if (key === 'ultra') return 'high';
  if (key === 'high') return 'smooth';
  return null;
}

export interface QualityGovernorOptions {
  /** 低于这个平均帧率判定为卡顿，默认 45 */
  fpsFloor?: number;
  /** 连续低于 fpsFloor 持续多少毫秒才降档，默认 3000 */
  sustainedMs?: number;
  /** 自动降级次数上限，默认 2（ultra → high → smooth） */
  maxDowngrades?: number;
}

export interface QualityGovernorState {
  quality: QualityKey;
  downgrades: number;
  belowMs: number;
  fpsFloor: number;
  sustainedMs: number;
  maxDowngrades: number;
}

/** 帧率守卫：纯状态机，sample 返回（可能已降档的）当前档位 */
export class QualityGovernor {
  private quality: QualityKey;
  private downgrades = 0;
  private belowMs = 0;
  private readonly fpsFloor: number;
  private readonly sustainedMs: number;
  private readonly maxDowngrades: number;

  constructor(initial: QualityKey = 'ultra', options: QualityGovernorOptions = {}) {
    this.quality = initial;
    this.fpsFloor = options.fpsFloor ?? 45;
    this.sustainedMs = options.sustainedMs ?? 3000;
    this.maxDowngrades = options.maxDowngrades ?? 2;
  }

  /** 喂一帧耗时（毫秒）；返回当前应使用的画质档 */
  sample(frameMs: number): QualityKey {
    if (!Number.isFinite(frameMs) || frameMs <= 0) return this.quality;
    const fps = 1000 / frameMs;
    if (fps < this.fpsFloor) {
      this.belowMs += frameMs;
      if (this.belowMs >= this.sustainedMs) {
        this.belowMs = 0;
        this.tryDowngrade();
      }
    } else {
      // 只要出现一帧达标就清零：要求“持续”低帧率
      this.belowMs = 0;
    }
    return this.quality;
  }

  /** 手动切档：重置降级计数 */
  reset(key: QualityKey): void {
    this.quality = key;
    this.downgrades = 0;
    this.belowMs = 0;
  }

  /** 已到 smooth 或次数用尽时不再降，返回 null */
  private tryDowngrade(): QualityKey | null {
    if (this.downgrades >= this.maxDowngrades) return null;
    const next = lowerQuality(this.quality);
    if (next === null) return null;
    this.quality = next;
    this.downgrades += 1;
    return next;
  }

  get state(): QualityGovernorState {
    return {
      quality: this.quality,
      downgrades: this.downgrades,
      belowMs: this.belowMs,
      fpsFloor: this.fpsFloor,
      sustainedMs: this.sustainedMs,
      maxDowngrades: this.maxDowngrades,
    };
  }
}