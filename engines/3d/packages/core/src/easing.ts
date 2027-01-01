export type EasingFn = (t: number) => number;

export function clamp01(t: number): number {
  if (!Number.isFinite(t)) return t > 0 ? 1 : 0;
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

export const linear: EasingFn = (t) => clamp01(t);

export const easeInQuad: EasingFn = (t) => {
  const x = clamp01(t);
  return x * x;
};

export const easeOutQuad: EasingFn = (t) => {
  const x = clamp01(t);
  const y = 1 - x;
  return 1 - y * y;
};

export const easeInOutQuad: EasingFn = (t) => {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - ((-2 * x + 2) ** 2) / 2;
};

export const easeInCubic: EasingFn = (t) => {
  const x = clamp01(t);
  return x * x * x;
};

export const easeOutCubic: EasingFn = (t) => {
  const x = clamp01(t);
  const y = 1 - x;
  return 1 - y * y * y;
};

export const easeInOutCubic: EasingFn = (t) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2;
};

/** 结尾带一次轻微回弹（峰值约 1.1） */
export const easeOutBack: EasingFn = (t) => {
  const x = clamp01(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const y = x - 1;
  return 1 + c3 * y * y * y + c1 * y * y;
};