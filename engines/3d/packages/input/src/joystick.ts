// 虚拟摇杆：纯数学状态机，指针事件由调用方喂入（DOM 层只负责 pointerdown/move/up 转发）。

export interface JoystickVector {
  /** 归一化输出（-1..1），已过死区并裁剪到单位圆 */
  x: number;
  y: number;
  magnitude: number;
  /** 弧度，0 朝右，顺时针为正（屏幕坐标 y 向下） */
  angle: number;
}

export interface JoystickState extends JoystickVector {
  active: boolean;
  pointerId: number | null;
  originX: number;
  originY: number;
  knobX: number;
  knobY: number;
}

export function computeJoystickVector(dx: number, dy: number, radius: number, deadzone = 0.15): JoystickVector {
  if (!(radius > 0)) throw new RangeError('joystick radius must be > 0');
  const rawMagnitude = Math.hypot(dx, dy);
  const clamped = Math.min(1, rawMagnitude / radius);
  const dz = Math.max(0, Math.min(0.95, deadzone));
  const angle = Math.atan2(dy, dx);
  if (clamped <= dz || rawMagnitude < 1e-9) {
    return { x: 0, y: 0, magnitude: 0, angle };
  }
  const rescaled = (clamped - dz) / (1 - dz);
  return {
    x: (dx / rawMagnitude) * rescaled,
    y: (dy / rawMagnitude) * rescaled,
    magnitude: rescaled,
    angle,
  };
}

export interface VirtualJoystickOptions {
  radius: number;
  /** 摇杆底盘中心（CSS 像素）；缺省为触点落点（动态摇杆） */
  centerX?: number;
  centerY?: number;
  deadzone?: number;
  /** 最大可拖动距离，默认等于 radius */
  knobRadius?: number;
}

export class VirtualJoystick {
  readonly radius: number;
  readonly deadzone: number;
  readonly knobRadius: number;
  private readonly fixedCenter: { x: number; y: number } | null;
  private state: JoystickState;

  constructor(options: VirtualJoystickOptions) {
    if (!(options.radius > 0)) throw new RangeError('joystick radius must be > 0');
    this.radius = options.radius;
    this.deadzone = options.deadzone ?? 0.15;
    this.knobRadius = options.knobRadius ?? options.radius;
    this.fixedCenter = options.centerX !== undefined && options.centerY !== undefined
      ? { x: options.centerX, y: options.centerY }
      : null;
    this.state = {
      active: false,
      pointerId: null,
      originX: 0,
      originY: 0,
      knobX: 0,
      knobY: 0,
      x: 0,
      y: 0,
      magnitude: 0,
      angle: 0,
    };
  }

  get active(): boolean {
    return this.state.active;
  }

  get vector(): JoystickVector {
    return { x: this.state.x, y: this.state.y, magnitude: this.state.magnitude, angle: this.state.angle };
  }

  get snapshot(): JoystickState {
    return { ...this.state };
  }

  /** 按下：动态摇杆以触点落点为圆心；已有活跃指针时忽略第二根手指 */
  pointerDown(pointerId: number, x: number, y: number): boolean {
    if (this.state.active) return false;
    const originX = this.fixedCenter ? this.fixedCenter.x : x;
    const originY = this.fixedCenter ? this.fixedCenter.y : y;
    this.state = { ...this.state, active: true, pointerId, originX, originY };
    this.update(x, y);
    return true;
  }

  pointerMove(pointerId: number, x: number, y: number): boolean {
    if (!this.state.active || this.state.pointerId !== pointerId) return false;
    this.update(x, y);
    return true;
  }

  pointerUp(pointerId: number): boolean {
    if (!this.state.active || this.state.pointerId !== pointerId) return false;
    this.reset();
    return true;
  }

  private update(x: number, y: number): void {
    const dx = x - this.state.originX;
    const dy = y - this.state.originY;
    const vec = computeJoystickVector(dx, dy, this.radius, this.deadzone);
    // 摇杆头位置按 magnitude 缩放（与输出一致的死区后位移）
    const rawLen = Math.hypot(dx, dy);
    const knobLen = Math.min(this.knobRadius, rawLen) * (vec.magnitude > 0 ? 1 : 0);
    const nx = rawLen > 0 ? dx / rawLen : 0;
    const ny = rawLen > 0 ? dy / rawLen : 0;
    this.state = {
      ...this.state,
      knobX: nx * knobLen,
      knobY: ny * knobLen,
      x: vec.x,
      y: vec.y,
      magnitude: vec.magnitude,
      angle: vec.angle,
    };
  }

  reset(): void {
    this.state = {
      active: false,
      pointerId: null,
      originX: 0,
      originY: 0,
      knobX: 0,
      knobY: 0,
      x: 0,
      y: 0,
      magnitude: 0,
      angle: 0,
    };
  }
}