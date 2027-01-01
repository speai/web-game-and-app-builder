// DialogController：模态弹窗（焦点陷阱 / Esc 关闭 / 关闭后焦点回到触发元素 / aria-modal + aria-live 播报）。

import { el } from './dom.js';
import { AriaAnnouncer, computeFocusNav, getFocusableElements } from './a11y.js';

export interface DialogAction {
  id: string;
  label: string;
  primary?: boolean;
}

export interface DialogOpenOptions {
  title: string;
  body?: string;
  actions: DialogAction[];
  onAction?: (actionId: string) => void;
  /** 关闭后把焦点还给它（不传则记住 open 时的 activeElement） */
  trigger?: HTMLElement | null;
  /** 点遮罩 / 按 Esc 是否可关，默认 true */
  dismissible?: boolean;
  onClose?: () => void;
}

/** 纯函数：初始焦点优先落在主按钮（primary），否则第一个动作，没有动作落弹窗本身（-1） */
export function pickInitialFocusIndex(actions: readonly DialogAction[]): number {
  if (actions.length === 0) return -1;
  const primary = actions.findIndex((action) => action.primary === true);
  return primary >= 0 ? primary : 0;
}

export class DialogController {
  readonly host: HTMLElement;
  readonly announcer: AriaAnnouncer;
  private readonly announcerOwned: boolean;
  private backdrop: HTMLElement | null = null;
  private dialogEl: HTMLElement | null = null;
  private options: DialogOpenOptions | null = null;
  private lastTrigger: HTMLElement | null = null;
  private readonly onKeyDown: (event: KeyboardEvent) => void;
  private openState = false;

  constructor(host: HTMLElement = document.body, announcer?: AriaAnnouncer) {
    this.host = host;
    this.announcerOwned = !announcer;
    this.announcer = announcer ?? new AriaAnnouncer();
    this.onKeyDown = (event: KeyboardEvent) => this.handleKeyDown(event);
  }

  get isOpen(): boolean {
    return this.openState;
  }

  get dialogElement(): HTMLElement | null {
    return this.dialogEl;
  }

  open(options: DialogOpenOptions): void {
    if (this.openState) this.close(false);
    this.options = options;
    this.lastTrigger = options.trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    const titleId = `g3d-dialog-title-${Date.now().toString(36)}`;
    const dialog = el('div', {
      className: 'g3d-dialog',
      attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, tabindex: '-1', 'data-dialog': '1' },
      children: [
        el('h2', { className: 'g3d-dialog__title', text: options.title, attrs: { id: titleId } }),
        ...(options.body ? [el('p', { className: 'g3d-dialog__body', text: options.body })] : []),
      ],
    });
    const actionsBar = el('div', { className: 'g3d-dialog__actions' });
    const buttons: HTMLButtonElement[] = [];
    options.actions.forEach((action, index) => {
      const button = el('button', {
        className: action.primary ? 'g3d-btn g3d-btn--primary' : 'g3d-btn',
        text: action.label,
        attrs: { type: 'button', 'data-action': action.id, 'data-dialog-action': String(index) },
        on: {
          click: () => {
            const handler = this.options?.onAction;
            const actionId = action.id;
            this.close(true);
            handler?.(actionId);
          },
        },
      });
      buttons.push(button);
      actionsBar.append(button);
    });
    dialog.append(actionsBar);
    const backdrop = el('div', {
      className: 'g3d-dialog-backdrop',
      attrs: { 'data-dialog-backdrop': '1' },
      on: {
        click: (event) => {
          if (event.target === backdrop && (this.options?.dismissible ?? true)) this.close(true);
        },
      },
      children: [dialog],
    });
    this.backdrop = backdrop;
    this.dialogEl = dialog;
    this.host.append(backdrop);
    document.addEventListener('keydown', this.onKeyDown, true);
    this.openState = true;
    const focusIndex = pickInitialFocusIndex(options.actions);
    (focusIndex >= 0 ? buttons[focusIndex] : dialog)?.focus();
    this.announcer.announce(options.title);
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (!this.openState || !this.dialogEl) return;
    if (event.key === 'Escape' && (this.options?.dismissible ?? true)) {
      event.preventDefault();
      event.stopPropagation();
      this.close(true);
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = getFocusableElements(this.dialogEl);
    if (focusable.length === 0) {
      event.preventDefault();
      this.dialogEl.focus();
      return;
    }
    const currentIndex = focusable.indexOf(document.activeElement as HTMLElement);
    const nextIndex = computeFocusNav(focusable.length, currentIndex, event.shiftKey);
    event.preventDefault();
    focusable[nextIndex]?.focus();
  }

  /** 关闭弹窗；restoreFocus=false 用于立刻打开新弹窗时避免焦点闪回 */
  close(restoreFocus = true): void {
    if (!this.openState) return;
    this.openState = false;
    document.removeEventListener('keydown', this.onKeyDown, true);
    this.backdrop?.remove();
    this.backdrop = null;
    this.dialogEl = null;
    const onClose = this.options?.onClose;
    this.options = null;
    if (restoreFocus) {
      const target = this.lastTrigger;
      if (target && target.isConnected) target.focus();
    }
    onClose?.();
  }

  dispose(): void {
    this.close(false);
    if (this.announcerOwned) this.announcer.dispose();
  }
}