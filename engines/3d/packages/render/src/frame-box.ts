// FrameBox：把「视口 + 安全区」换算成统一的取景矩形，供相机拟合、HUD、射线坐标共用。
// 坐标原点在容器左上角，单位为 CSS 像素。

export interface SafeArea {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface FrameBoxInput {
  width: number;
  height: number;
  /** 刘海 / 圆角 / 底部手势条的安全区；缺省 0 */
  safe?: Partial<SafeArea>;
  /** 期望的参考宽高比（可选，只用于报告，不做黑边裁剪） */
  designAspect?: number;
}

export interface FrameBox {
  x: number;
  y: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
  aspect: number;
  portrait: boolean;
  safe: SafeArea;
  designAspect: number | null;
}

function clampSafe(value: number | undefined): number {
  if (!Number.isFinite(value) || value === undefined || value < 0) return 0;
  return value;
}

export function computeFrameBox(input: FrameBoxInput): FrameBox {
  const width = Number.isFinite(input.width) ? Math.max(1, input.width) : 1;
  const height = Number.isFinite(input.height) ? Math.max(1, input.height) : 1;
  let safe: SafeArea = {
    top: clampSafe(input.safe?.top),
    right: clampSafe(input.safe?.right),
    bottom: clampSafe(input.safe?.bottom),
    left: clampSafe(input.safe?.left),
  };
  // 安全区过大时按比例压缩，保证内部至少 1px
  const horizontal = safe.left + safe.right;
  if (horizontal > width - 1 && horizontal > 0) {
    const scale = (width - 1) / horizontal;
    safe = { ...safe, left: safe.left * scale, right: safe.right * scale };
  }
  const vertical = safe.top + safe.bottom;
  if (vertical > height - 1 && vertical > 0) {
    const scale = (height - 1) / vertical;
    safe = { ...safe, top: safe.top * scale, bottom: safe.bottom * scale };
  }
  const innerWidth = Math.max(1, width - safe.left - safe.right);
  const innerHeight = Math.max(1, height - safe.top - safe.bottom);
  return {
    x: safe.left,
    y: safe.top,
    width: innerWidth,
    height: innerHeight,
    cx: safe.left + innerWidth / 2,
    cy: safe.top + innerHeight / 2,
    aspect: innerWidth / innerHeight,
    portrait: innerHeight >= innerWidth,
    safe,
    designAspect: input.designAspect ?? null,
  };
}

/** 把 FrameBox 内的归一化坐标（0..1）映射到容器像素坐标 */
export function frameBoxToPixels(box: FrameBox, u: number, v: number): [number, number] {
  return [box.x + u * box.width, box.y + v * box.height];
}

/** 容器像素坐标是否落在取景矩形内（用于忽略安全区内的误触） */
export function frameBoxContains(box: FrameBox, px: number, py: number): boolean {
  return px >= box.x && px <= box.x + box.width && py >= box.y && py <= box.y + box.height;
}