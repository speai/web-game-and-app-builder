// 输入层：键盘（KeyboardInput）+ 触摸手势（SwipeDetector）+ 底部大按钮，统一成 lane-runner 指令。

import { KeyboardInput, SwipeDetector } from '@games3d/input';
import type { ControlScheme } from './options.js';

export type ControlSource = 'key' | 'swipe' | 'button';
/** 游戏指令（字符串形式；main 映射成内核的 { type } 命令对象） */
export type GameCommand = 'lane-left' | 'lane-right' | 'jump' | 'slide' | 'surge';

export interface InputHandlers {
  onCommand(cmd: GameCommand, source: ControlSource): void;
  onPause(): void;
  onRestart(): void;
}

const CMD_ATTRS = ['lane-left', 'lane-right', 'jump', 'slide', 'surge'] as const;
type CmdAttr = (typeof CMD_ATTRS)[number];

function isCmdAttr(v: string | undefined): v is CmdAttr {
  return v !== undefined && (CMD_ATTRS as readonly string[]).includes(v);
}

export class InputController {
  private readonly keyboard: KeyboardInput;
  private readonly swipe = new SwipeDetector();
  private readonly layer: HTMLElement;
  private readonly buttons: HTMLButtonElement[] = [];
  private readonly handlers: InputHandlers;
  private readonly detachFns: Array<() => void> = [];
  private pointerId: number | null = null;
  private enabled = false;
  private scheme: ControlScheme = 'both';

  constructor(layer: HTMLElement, handlers: InputHandlers) {
    this.layer = layer;
    this.handlers = handlers;
    this.keyboard = new KeyboardInput({ preventDefault: true });

    for (const btn of layer.querySelectorAll<HTMLButtonElement>('button[data-cmd]')) {
      const cmd = btn.dataset.cmd;
      if (!isCmdAttr(cmd)) continue;
      this.buttons.push(btn);
      const onDown = (e: PointerEvent): void => {
        if (!this.enabled || this.scheme === 'swipe') return;
        // 防止按钮触发 canvas 手势或长按菜单
        e.preventDefault();
        e.stopPropagation();
        this.handlers.onCommand(cmd, 'button');
      };
      btn.addEventListener('pointerdown', onDown);
      this.detachFns.push(() => btn.removeEventListener('pointerdown', onDown));
    }

    const onDown = (e: PointerEvent): void => {
      if (!this.enabled || this.scheme === 'buttons') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target && typeof target.closest === 'function' && target.closest('button')) return;
      if (this.pointerId !== null) return;
      if (!this.swipe.begin(e.pointerId, e.clientX, e.clientY, performance.now())) return;
      this.pointerId = e.pointerId;
      try {
        this.layer.setPointerCapture(e.pointerId);
      } catch {
        /* 某些环境不支持捕获，忽略 */
      }
    };
    const onMove = (e: PointerEvent): void => {
      if (e.pointerId !== this.pointerId) return;
      this.swipe.move(e.pointerId, e.clientX, e.clientY);
    };
    const finish = (e: PointerEvent, cancelled: boolean): void => {
      if (e.pointerId !== this.pointerId) return;
      this.pointerId = null;
      try {
        this.layer.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      if (cancelled) {
        this.swipe.cancel();
        return;
      }
      const result = this.swipe.end(e.pointerId, e.clientX, e.clientY, performance.now());
      if (result.type === 'swipe' && result.direction) {
        this.emitSwipe(result.direction);
      } else if (result.type === 'tap') {
        this.handlers.onCommand('jump', 'swipe');
      }
    };
    const onUp = (e: PointerEvent): void => finish(e, false);
    const onCancel = (e: PointerEvent): void => finish(e, true);

    layer.addEventListener('pointerdown', onDown);
    layer.addEventListener('pointermove', onMove);
    layer.addEventListener('pointerup', onUp);
    layer.addEventListener('pointercancel', onCancel);
    this.detachFns.push(() => {
      layer.removeEventListener('pointerdown', onDown);
      layer.removeEventListener('pointermove', onMove);
      layer.removeEventListener('pointerup', onUp);
      layer.removeEventListener('pointercancel', onCancel);
    });
  }

  private emitSwipe(direction: 'up' | 'down' | 'left' | 'right'): void {
    const cmd: GameCommand = direction === 'left' ? 'lane-left' : direction === 'right' ? 'lane-right' : direction === 'up' ? 'jump' : 'slide';
    this.handlers.onCommand(cmd, 'swipe');
  }

  /** 切换操控方式（同步按钮显隐与手势开关） */
  setScheme(scheme: ControlScheme): void {
    this.scheme = scheme;
    this.layer.dataset.scheme = scheme;
    this.layer.classList.toggle('show-buttons', scheme !== 'swipe');
    this.layer.classList.toggle('allow-swipe', scheme !== 'buttons');
    if (scheme === 'swipe') {
      for (const btn of this.buttons) btn.tabIndex = -1;
      this.layer.classList.remove('show-buttons');
    } else {
      for (const btn of this.buttons) btn.tabIndex = 0;
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.layer.classList.toggle('is-live', enabled);
    if (!enabled) {
      this.pointerId = null;
      this.swipe.cancel();
      this.keyboard.consumePressed();
    }
  }

  /** 每帧轮询键盘边沿事件；方向 / 动作只在可玩状态生效，暂停 / 重开始终上报 */
  poll(): void {
    const actions = this.keyboard.consumePressed();
    for (const a of actions) {
      if (a === 'pause') {
        this.handlers.onPause();
        continue;
      }
      if (a === 'restart') {
        this.handlers.onRestart();
        continue;
      }
      if (!this.enabled) continue;
      switch (a) {
        case 'left':
          this.handlers.onCommand('lane-left', 'key');
          break;
        case 'right':
          this.handlers.onCommand('lane-right', 'key');
          break;
        case 'up':
        case 'primary':
          this.handlers.onCommand('jump', 'key');
          break;
        case 'down':
          this.handlers.onCommand('slide', 'key');
          break;
        case 'secondary':
          this.handlers.onCommand('surge', 'key');
          break;
        default:
          break;
      }
    }
  }

  dispose(): void {
    for (const fn of this.detachFns) fn();
    this.detachFns.length = 0;
    this.keyboard.dispose();
  }
}