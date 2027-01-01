// 无障碍基础件：aria-live 播报器、焦点陷阱顺序计算、reduced-motion 查询。

export interface FocusableLike {
  disabled?: boolean;
  hidden?: boolean;
  getAttribute(name: string): string | null;
}

/** 计算 Tab / Shift+Tab 在 length 个可聚焦元素中的下一个下标（循环）；没有元素返回 -1 */
export function computeFocusNav(count: number, currentIndex: number, backwards = false): number {
  if (count <= 0) return -1;
  if (currentIndex < 0 || currentIndex >= count) return backwards ? count - 1 : 0;
  if (backwards) return currentIndex === 0 ? count - 1 : currentIndex - 1;
  return currentIndex === count - 1 ? 0 : currentIndex + 1;
}

/** 过滤出真正可聚焦的元素（排除 disabled / hidden / tabindex=-1 / aria-hidden=true） */
export function isFocusableLike(node: FocusableLike): boolean {
  if (node.disabled === true || node.hidden === true) return false;
  if (node.getAttribute('tabindex') === '-1') return false;
  if (node.getAttribute('aria-hidden') === 'true') return false;
  if (node.getAttribute('disabled') !== null) return false;
  return true;
}

export const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((node) => isFocusableLike(node as unknown as FocusableLike));
}

export interface AnnouncerOptions {
  /** 默认 polite；错误 / 倒计时提醒用 assertive */
  politeness?: 'polite' | 'assertive';
  /** 想挂在已有元素上时传入；不传则自动创建（需要 document） */
  element?: HTMLElement;
}

/** aria-live 播报器：把成绩 / 弹窗 / 状态变化读给读屏器 */
export class AriaAnnouncer {
  readonly element: HTMLElement;
  private readonly politeness: 'polite' | 'assertive';
  private readonly history: string[] = [];
  private clearTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: AnnouncerOptions = {}) {
    this.politeness = options.politeness ?? 'polite';
    if (options.element) {
      this.element = options.element;
    } else {
      const node = document.createElement('div');
      node.className = 'g3d-sr-only g3d-live-region';
      node.id = `g3d-live-${Math.floor(performance.now() * 1000) % 1000000}`;
      document.body.append(node);
      this.element = node;
    }
    this.element.setAttribute('role', 'status');
    this.element.setAttribute('aria-live', this.politeness);
    this.element.setAttribute('aria-atomic', 'true');
  }

  announce(text: string): void {
    const message = text.trim();
    if (!message) return;
    this.history.push(message);
    if (this.history.length > 20) this.history.shift();
    // 先清空再写入，保证连续相同文案也会被读屏器重新播报
    this.element.textContent = '';
    if (this.clearTimer !== null) clearTimeout(this.clearTimer);
    this.clearTimer = setTimeout(() => {
      this.element.textContent = message;
      this.clearTimer = null;
    }, 20);
  }

  /** 同步写入（测试 / 首屏立即播报用） */
  announceNow(text: string): void {
    const message = text.trim();
    if (!message) return;
    this.history.push(message);
    this.element.textContent = message;
  }

  get lastMessage(): string | null {
    return this.history.length > 0 ? (this.history[this.history.length - 1] ?? null) : null;
  }

  get messages(): readonly string[] {
    return this.history;
  }

  dispose(): void {
    if (this.clearTimer !== null) clearTimeout(this.clearTimer);
    this.element.remove();
  }
}

/** 是否开启了 reduced-motion（无 matchMedia 的宿主返回 false） */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}