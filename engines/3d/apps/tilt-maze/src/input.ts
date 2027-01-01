// tilt-maze 输入层：拖拽倾斜（相对按下点）/ 固定摇杆 / 键盘方向键 · WASD → 归一化倾斜向量 (x, z) ∈ [-1,1]²。
// 方向约定：屏幕右 = +x（棋盘 +X 方向加速度），屏幕下 = +z（棋盘 +Z 方向加速度），与镜头俯视机位严格一致。

import type { Scheme } from './options.js';

export interface TiltVector {
  x: number;
  z: number;
}

export interface ControlVisual {
  active: boolean;
  mode: 'drag' | 'pad';
  ox: number;
  oy: number;
  kx: number;
  ky: number;
  radius: number;
}

export interface InputControllerOptions {
  onPause: () => void;
  onRestart: () => void;
  /** 摇杆可视指示器（UI 层提供的 DOM 元素） */
  indicator?: HTMLElement | null;
  /** 固定摇杆热区元素（scheme = pad 时只有落在它附近才响应） */
  padZone?: HTMLElement | null;
}

const KEY_LEFT = new Set(['ArrowLeft', 'a', 'A']);
const KEY_RIGHT = new Set(['ArrowRight', 'd', 'D']);
const KEY_UP = new Set(['ArrowUp', 'w', 'W']);
const KEY_DOWN = new Set(['ArrowDown', 's', 'S']);

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export class InputController {
  private readonly el: HTMLElement;
  private readonly opts: InputControllerOptions;
  private scheme: Scheme = 'both';
  private enabled = false;
  private pointerId: number | null = null;
  private injected = false;
  private pointerMode: 'drag' | 'pad' = 'drag';
  private ox = 0;
  private oy = 0;
  private px = 0;
  private pz = 0;
  private radius = 72;
  private readonly keys = new Set<string>();
  private disposed = false;

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (!this.enabled || this.pointerId !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const rect = this.el.getBoundingClientRect();
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;
    if (this.scheme === 'pad' && !this.inPadZone(e.clientX, e.clientY)) return;
    let anchorX = lx;
    let anchorY = ly;
    let mode: 'drag' | 'pad' = 'drag';
    if (this.scheme === 'pad') {
      mode = 'pad';
      const zone = this.opts.padZone;
      if (zone) {
        const zr = zone.getBoundingClientRect();
        anchorX = zr.left + zr.width / 2 - rect.left;
        anchorY = zr.top + zr.height / 2 - rect.top;
      }
    }
    this.pointerId = e.pointerId;
    this.injected = false;
    this.pointerMode = mode;
    this.ox = anchorX;
    this.oy = anchorY;
    this.radius = clamp(Math.min(rect.width, rect.height) * 0.16, 54, 112);
    this.updateFromPointer(lx, ly);
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      /* 某些环境不支持 capture */
    }
    e.preventDefault();
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    const rect = this.el.getBoundingClientRect();
    this.updateFromPointer(e.clientX - rect.left, e.clientY - rect.top);
    e.preventDefault();
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.pointerId) return;
    this.releasePointer();
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      this.opts.onPause();
      return;
    }
    if (e.key === 'r' || e.key === 'R') {
      this.opts.onRestart();
      return;
    }
    if (KEY_LEFT.has(e.key) || KEY_RIGHT.has(e.key) || KEY_UP.has(e.key) || KEY_DOWN.has(e.key)) {
      this.keys.add(e.key);
      if (this.enabled) e.preventDefault();
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key);
  };

  private readonly onBlur = (): void => {
    this.keys.clear();
    this.releasePointer();
  };

  constructor(el: HTMLElement, options: InputControllerOptions) {
    this.el = el;
    this.opts = options;
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointermove', this.onPointerMove);
    el.addEventListener('pointerup', this.onPointerUp);
    el.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  private inPadZone(clientX: number, clientY: number): boolean {
    const zone = this.opts.padZone;
    if (!zone) return true;
    const r = zone.getBoundingClientRect();
    const pad = 46;
    return clientX >= r.left - pad && clientX <= r.right + pad && clientY >= r.top - pad && clientY <= r.bottom + pad;
  }

  private updateFromPointer(lx: number, ly: number): void {
    const dx = lx - this.ox;
    const dy = ly - this.oy;
    const r = this.radius;
    let vx = clamp(dx / r, -1, 1);
    let vz = clamp(dy / r, -1, 1);
    const len = Math.hypot(vx, vz);
    if (len > 1) {
      vx /= len;
      vz /= len;
    }
    this.px = vx;
    this.pz = vz;
    this.renderIndicator();
  }

  private releasePointer(): void {
    if (this.pointerId !== null) {
      try {
        this.el.releasePointerCapture(this.pointerId);
      } catch {
        /* ignore */
      }
    }
    this.pointerId = null;
    this.injected = false;
    this.px = 0;
    this.pz = 0;
    this.renderIndicator();
  }

  private renderIndicator(): void {
    const ind = this.opts.indicator;
    if (!ind) return;
    const active = this.pointerId !== null;
    if (!active) {
      ind.dataset.active = '0';
      return;
    }
    ind.dataset.active = '1';
    ind.dataset.mode = this.pointerMode;
    const kx = Math.round(this.px * this.radius * 0.55);
    const ky = Math.round(this.pz * this.radius * 0.55);
    if (this.pointerMode === 'pad') {
      const zone = this.opts.padZone;
      if (zone) {
        const zr = zone.getBoundingClientRect();
        const er = this.el.getBoundingClientRect();
        ind.style.left = `${Math.round(zr.left + zr.width / 2 - er.left)}px`;
        ind.style.top = `${Math.round(zr.top + zr.height / 2 - er.top)}px`;
      } else {
        ind.style.left = '';
        ind.style.top = '';
      }
      ind.style.setProperty('--tx', `${kx}px`);
      ind.style.setProperty('--ty', `${ky}px`);
    } else {
      ind.style.left = `${Math.round(this.ox)}px`;
      ind.style.top = `${Math.round(this.oy)}px`;
      ind.style.setProperty('--tx', `${kx}px`);
      ind.style.setProperty('--ty', `${ky}px`);
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.keys.clear();
      this.releasePointer();
    }
  }

  setScheme(scheme: Scheme): void {
    this.scheme = scheme;
    this.injected = false;
    this.releasePointer();
    this.el.dataset.scheme = scheme;
  }

  getScheme(): Scheme {
    return this.scheme;
  }

  /** 每个渲染帧调用：清理失焦按键（blur 已处理，此处保留扩展点） */
  poll(): void {
    /* no-op：键盘状态由事件直接维护 */
  }

  /** 当前倾斜向量：指针拖拽优先，否则键盘（对角线归一化到 0.707） */
  tilt(): TiltVector {
    if (this.pointerId !== null || this.injected) return { x: this.px, z: this.pz };
    let kx = 0;
    let kz = 0;
    for (const k of this.keys) {
      if (KEY_LEFT.has(k)) kx -= 1;
      else if (KEY_RIGHT.has(k)) kx += 1;
      else if (KEY_UP.has(k)) kz -= 1;
      else if (KEY_DOWN.has(k)) kz += 1;
    }
    kx = clamp(kx, -1, 1);
    kz = clamp(kz, -1, 1);
    if (kx !== 0 && kz !== 0) {
      kx *= 0.7071;
      kz *= 0.7071;
    }
    return { x: kx, z: kz };
  }

  visual(): ControlVisual {
    return {
      active: this.pointerId !== null,
      mode: this.pointerMode,
      ox: this.ox,
      oy: this.oy,
      kx: this.px,
      ky: this.pz,
      radius: this.radius,
    };
  }

  /** 调试 / 探针：直接按归一化向量注入指针状态（不依赖真实触摸） */
  injectPointer(x: number, z: number, active = true): void {
    if (!active) {
      this.releasePointer();
      return;
    }
    this.injected = true;
    this.pointerMode = 'drag';
    this.ox = 0;
    this.oy = 0;
    const len = Math.hypot(x, z);
    const k = len > 1 ? 1 / len : 1;
    this.px = x * k;
    this.pz = z * k;
    this.radius = 80;
    const ind = this.opts.indicator;
    if (ind) {
      ind.dataset.active = '1';
      ind.dataset.mode = 'drag';
      ind.style.left = `${Math.round(this.el.clientWidth / 2)}px`;
      ind.style.top = `${Math.round(this.el.clientHeight * 0.62)}px`;
      ind.style.setProperty('--tx', `${Math.round(this.px * this.radius * 0.55)}px`);
      ind.style.setProperty('--ty', `${Math.round(this.pz * this.radius * 0.55)}px`);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.el.removeEventListener('pointerdown', this.onPointerDown);
    this.el.removeEventListener('pointermove', this.onPointerMove);
    this.el.removeEventListener('pointerup', this.onPointerUp);
    this.el.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }
}