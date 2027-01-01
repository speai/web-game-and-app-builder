// 键盘输入：把物理按键映射到语义动作（左右 / 上下 / 主操作 / 暂停），可注入事件目标单测。

export type InputAction = 'left' | 'right' | 'up' | 'down' | 'primary' | 'secondary' | 'pause' | 'restart';

export const DEFAULT_KEY_MAP: Readonly<Record<string, InputAction>> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  Space: 'primary',
  Enter: 'primary',
  KeyE: 'secondary',
  Escape: 'pause',
  KeyP: 'pause',
  KeyR: 'restart',
};

export interface KeyEventLike {
  code: string;
  repeat?: boolean;
  preventDefault?: () => void;
}

export interface KeyTargetLike {
  addEventListener(type: 'keydown' | 'keyup' | 'blur', listener: (event: KeyEventLike) => void): void;
  removeEventListener(type: 'keydown' | 'keyup' | 'blur', listener: (event: KeyEventLike) => void): void;
}

export interface KeyboardInputOptions {
  target?: KeyTargetLike;
  /** 覆盖 / 追加按键映射 */
  map?: Record<string, InputAction>;
  /** 是否阻止方向键 / 空格滚动页面，默认 true */
  preventDefault?: boolean;
}

export class KeyboardInput {
  private readonly target: KeyTargetLike | null;
  private readonly map: Record<string, InputAction>;
  private readonly prevent: boolean;
  private readonly down = new Set<InputAction>();
  private readonly pressedThisFrame = new Set<InputAction>();
  private readonly onKeyDown: (event: KeyEventLike) => void;
  private readonly onKeyUp: (event: KeyEventLike) => void;
  private readonly onBlur: () => void;

  constructor(options: KeyboardInputOptions = {}) {
    this.map = { ...DEFAULT_KEY_MAP, ...(options.map ?? {}) };
    this.prevent = options.preventDefault ?? true;
    if (options.target) {
      this.target = options.target;
    } else if (typeof window !== 'undefined') {
      this.target = window as unknown as KeyTargetLike;
    } else {
      this.target = null;
    }
    this.onKeyDown = (event) => {
      const action = this.map[event.code];
      if (!action) return;
      if (this.prevent) event.preventDefault?.();
      if (!event.repeat && !this.down.has(action)) this.pressedThisFrame.add(action);
      this.down.add(action);
    };
    this.onKeyUp = (event) => {
      const action = this.map[event.code];
      if (!action) return;
      this.down.delete(action);
    };
    this.onBlur = () => this.clear();
    this.target?.addEventListener('keydown', this.onKeyDown);
    this.target?.addEventListener('keyup', this.onKeyUp);
    this.target?.addEventListener('blur', this.onBlur);
  }

  isDown(action: InputAction): boolean {
    return this.down.has(action);
  }

  /** 自上次 consumePressed() 以来是否刚按下过（边沿触发） */
  wasPressed(action: InputAction): boolean {
    return this.pressedThisFrame.has(action);
  }

  consumePressed(): InputAction[] {
    const actions = [...this.pressedThisFrame];
    this.pressedThisFrame.clear();
    return actions;
  }

  /** 归一化方向向量：左 -1 / 右 +1，下 +1 / 上 -1（屏幕坐标语义，y 向下为正） */
  axis(): { x: number; y: number } {
    const x = (this.down.has('right') ? 1 : 0) - (this.down.has('left') ? 1 : 0);
    const y = (this.down.has('down') ? 1 : 0) - (this.down.has('up') ? 1 : 0);
    const len = Math.hypot(x, y);
    if (len > 1) return { x: x / len, y: y / len };
    return { x, y };
  }

  clear(): void {
    this.down.clear();
    this.pressedThisFrame.clear();
  }

  dispose(): void {
    this.target?.removeEventListener('keydown', this.onKeyDown);
    this.target?.removeEventListener('keyup', this.onKeyUp);
    this.target?.removeEventListener('blur', this.onBlur);
    this.clear();
  }
}