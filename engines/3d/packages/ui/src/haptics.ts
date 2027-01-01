// Haptics 语义 cue：把“轻 / 中 / 重 / 成功 / 警告 / 错误 / 选择”映射成震动模式；不支持时静默降级。

export type HapticCue = 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error' | 'selection';

export const HAPTIC_CUES: readonly HapticCue[] = ['light', 'medium', 'heavy', 'success', 'warning', 'error', 'selection'];

export const HAPTIC_PATTERNS: Readonly<Record<HapticCue, readonly number[]>> = {
  light: [10],
  medium: [22],
  heavy: [38],
  selection: [6],
  success: [12, 40, 18],
  warning: [25, 50, 25],
  error: [45, 30, 45, 30, 60],
};

export function hapticPattern(cue: HapticCue): readonly number[] {
  const pattern = HAPTIC_PATTERNS[cue];
  if (!pattern) throw new RangeError(`unknown haptic cue: ${String(cue)}`);
  return pattern;
}

export interface HapticsOptions {
  enabled?: boolean;
  /**
   * 注入驱动器便于测试；缺省用 navigator.vibrate（不支持则静默）。
   * 0.11.0：第二参数带上语义 cue，Apps 据此交给平台层（Capacitor Haptics 原生插件 / Web 震动）。
   */
  vibrate?: (pattern: readonly number[], cue?: HapticCue) => boolean;
}

export class Haptics {
  private enabled: boolean;
  private readonly driver: ((pattern: readonly number[], cue?: HapticCue) => boolean) | null;

  constructor(options: HapticsOptions = {}) {
    this.enabled = options.enabled ?? true;
    if (options.vibrate) {
      this.driver = options.vibrate;
    } else if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      this.driver = (pattern) => navigator.vibrate([...pattern]);
    } else {
      this.driver = null;
    }
  }

  get isSupported(): boolean {
    return this.driver !== null;
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  /** 触发语义 cue；未启用 / 不支持 / 用户拒绝时返回 false，不抛错 */
  trigger(cue: HapticCue): boolean {
    if (!this.enabled || !this.driver) return false;
    try {
      return this.driver(hapticPattern(cue), cue) === true;
    } catch {
      return false;
    }
  }
}