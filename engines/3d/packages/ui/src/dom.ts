// 极简 DOM 构造工具，避免 innerHTML 拼字符串（防止品牌名 / 文案注入）。

export type Child = Node | string | null | undefined | false;

export interface ElementOptions {
  className?: string;
  text?: string;
  attrs?: Record<string, string | boolean | undefined>;
  on?: Partial<Record<keyof HTMLElementEventMap, (event: Event) => void>>;
  children?: Child[];
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, options: ElementOptions = {}): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (options.className) node.className = options.className;
  if (options.text !== undefined) node.textContent = options.text;
  if (options.attrs) {
    for (const [name, value] of Object.entries(options.attrs)) {
      if (value === false || value === undefined) continue;
      if (value === true) node.setAttribute(name, '');
      else node.setAttribute(name, value);
    }
  }
  if (options.on) {
    for (const [type, handler] of Object.entries(options.on)) {
      if (handler) node.addEventListener(type, handler);
    }
  }
  if (options.children) {
    for (const child of options.children) {
      if (child === null || child === undefined || child === false) continue;
      node.append(typeof child === 'string' ? document.createTextNode(child) : child);
    }
  }
  return node;
}