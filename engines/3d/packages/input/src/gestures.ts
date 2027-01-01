// 手势识别（滑动 / 点击 / 拖拽视角）与屏幕到 NDC 的射线换算：纯逻辑，可在 Node 单测。

export type SwipeDirection = 'up' | 'down' | 'left' | 'right';

export interface GestureThresholds {
  minSwipeDistance: number;
  maxTapDistance: number;
  maxTapDurationMs: number;
  maxSwipeDurationMs: number;
}

export const DEFAULT_GESTURE_THRESHOLDS: Readonly<GestureThresholds> = {
  minSwipeDistance: 24,
  maxTapDistance: 10,
  maxTapDurationMs: 300,
  maxSwipeDurationMs: 900,
};

export interface GestureResult {
  type: 'tap' | 'swipe' | 'none';
  direction?: SwipeDirection;
  distance: number;
  durationMs: number;
  x: number;
  y: number;
}

/** 按最大位移分量判定滑动方向（不满足 minDistance 返回 null） */
export function classifySwipe(dx: number, dy: number, minDistance = 24): SwipeDirection | null {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (Math.max(absX, absY) < minDistance) return null;
  if (absX >= absY) return dx >= 0 ? 'right' : 'left';
  return dy >= 0 ? 'down' : 'up';
}

export class SwipeDetector {
  readonly thresholds: GestureThresholds;
  private startX = 0;
  private startY = 0;
  private startTime = 0;
  private pointerId: number | null = null;
  private lastX = 0;
  private lastY = 0;

  constructor(thresholds: Partial<GestureThresholds> = {}) {
    this.thresholds = { ...DEFAULT_GESTURE_THRESHOLDS, ...thresholds };
  }

  begin(pointerId: number, x: number, y: number, timeMs: number): boolean {
    if (this.pointerId !== null) return false;
    this.pointerId = pointerId;
    this.startX = x;
    this.startY = y;
    this.lastX = x;
    this.lastY = y;
    this.startTime = timeMs;
    return true;
  }

  move(pointerId: number, x: number, y: number): boolean {
    if (this.pointerId !== pointerId) return false;
    this.lastX = x;
    this.lastY = y;
    return true;
  }

  end(pointerId: number, x: number, y: number, timeMs: number): GestureResult {
    if (this.pointerId !== pointerId) {
      return { type: 'none', distance: 0, durationMs: 0, x, y };
    }
    const dx = x - this.startX;
    const dy = y - this.startY;
    const distance = Math.hypot(dx, dy);
    const durationMs = Math.max(0, timeMs - this.startTime);
    this.pointerId = null;
    if (distance <= this.thresholds.maxTapDistance && durationMs <= this.thresholds.maxTapDurationMs) {
      return { type: 'tap', distance, durationMs, x, y };
    }
    if (durationMs <= this.thresholds.maxSwipeDurationMs) {
      const direction = classifySwipe(dx, dy, this.thresholds.minSwipeDistance);
      if (direction) return { type: 'swipe', direction, distance, durationMs, x, y };
    }
    return { type: 'none', distance, durationMs, x, y };
  }

  cancel(): void {
    this.pointerId = null;
  }

  get isTracking(): boolean {
    return this.pointerId !== null;
  }
}

export interface DragLookDelta {
  yaw: number;
  pitch: number;
}

/** 拖拽视角：像素位移 × 灵敏度 → 弧度增量，俯仰角钳制 */
export class DragLookTracker {
  sensitivity: number;
  private accumulatedYaw = 0;
  private accumulatedPitch = 0;

  constructor(sensitivity = 0.0045) {
    this.sensitivity = sensitivity;
  }

  addDelta(dx: number, dy: number): DragLookDelta {
    const yaw = -dx * this.sensitivity;
    const pitch = -dy * this.sensitivity;
    this.accumulatedYaw += yaw;
    this.accumulatedPitch += pitch;
    return { yaw, pitch };
  }

  /** 消费累积的 yaw/pitch（例如每帧写回相机）并清零 */
  consume(): DragLookDelta {
    const delta = { yaw: this.accumulatedYaw, pitch: this.accumulatedPitch };
    this.accumulatedYaw = 0;
    this.accumulatedPitch = 0;
    return delta;
  }

  reset(): void {
    this.accumulatedYaw = 0;
    this.accumulatedPitch = 0;
  }
}

/** 屏幕坐标（相对视口 CSS 像素，左上原点）→ NDC（-1..1，右上为正 y） */
export function screenToNdc(px: number, py: number, width: number, height: number): [number, number] {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  return [(px / w) * 2 - 1, -((py / h) * 2 - 1)];
}

/** 把 NDC 坐标放进 FrameBox 的安全取景区域内（安全区外返回 null，用于忽略误触） */
export function ndcInsideSafeArea(ndcX: number, ndcY: number, safeUv: { left: number; right: number; top: number; bottom: number }): boolean {
  const u = (ndcX + 1) / 2;
  const v = 1 - (ndcY + 1) / 2;
  return u >= safeUv.left && u <= safeUv.right && v >= safeUv.top && v <= safeUv.bottom;
}