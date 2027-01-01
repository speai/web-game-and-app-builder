// 颜色工具：全部纯函数、零依赖；用于主色派生、对比度校验与主题变量生成。

export type Rgb = readonly [number, number, number];

export function normalizeHex(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const raw = input.trim().toLowerCase();
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(raw);
  if (!m) return null;
  let h = m[1]!;
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return `#${h}`;
}

export function hexToRgb(hex: string): Rgb {
  const h = normalizeHex(hex) ?? '#000000';
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}

export function rgbToHex(rgb: Rgb): string {
  const c = (v: number): string => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(rgb[0])}${c(rgb[1])}${c(rgb[2])}`;
}

/** 线性混色：t=0 → a，t=1 → b。 */
export function mixHex(a: string, b: string, t: number): string {
  const k = Math.max(0, Math.min(1, t));
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return rgbToHex([ca[0] + (cb[0] - ca[0]) * k, ca[1] + (cb[1] - ca[1]) * k, ca[2] + (cb[2] - ca[2]) * k]);
}

export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(3))})`;
}

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG 2.x 对比度（1..21）。 */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

/** 在给定背景上挑出可读的文字色（#ffffff / #000000 / 主题 accentInk 候选中对比度最高者）。 */
export function readableInk(bg: string, candidates: readonly string[] = ['#ffffff', '#111111']): string {
  let best = candidates[0] ?? '#ffffff';
  let bestRatio = 0;
  for (const c of candidates) {
    const r = contrastRatio(bg, c);
    if (r > bestRatio) {
      bestRatio = r;
      best = c;
    }
  }
  return best;
}

/**
 * 主色在主题背景上的可读性修正：对比度不足 minRatio 时，逐步向白（深底）或向黑（浅底）混合，
 * 保证强调色文字 / 焦点环不会被背景吞掉；已达标的颜色原样返回。
 */
export function ensureContrast(accent: string, bg: string, minRatio = 3): string {
  const base = normalizeHex(accent) ?? '#ffa63d';
  if (contrastRatio(base, bg) >= minRatio) return base;
  const toward = relativeLuminance(bg) < 0.4 ? '#ffffff' : '#000000';
  for (let i = 1; i <= 10; i += 1) {
    const c = mixHex(base, toward, i * 0.08);
    if (contrastRatio(c, bg) >= minRatio) return c;
  }
  return toward;
}

export interface AccentSet {
  /** 用户 / 模板主色（已过对比度修正，可直接放在 bg 上当文字 / 图标色） */
  base: string;
  /** 主按钮渐变顶色 */
  top: string;
  /** 主按钮渐变底色 */
  strong: string;
  /** 主按钮 / 徽章上的文字色 */
  ink: string;
  /** 主色 18% 透明底（chip / 卡片高亮） */
  soft: string;
  /** 原始输入主色（未修正；用于色块展示） */
  raw: string;
}

export function deriveAccent(input: string, bg: string, mode: 'light' | 'dark'): AccentSet {
  const raw = normalizeHex(input) ?? '#ffa63d';
  const base = ensureContrast(raw, bg, 3);
  let top = mode === 'dark' ? mixHex(base, '#ffffff', 0.22) : mixHex(base, '#ffffff', 0.14);
  let strong = mode === 'dark' ? mixHex(base, '#000000', 0.16) : mixHex(base, '#000000', 0.14);
  let ink = readableInk(mixHex(top, strong, 0.5), ['#ffffff', '#000000']);
  // 梯度两端的文字对比度都至少 4.5:1（AA 正文）：不足的一端向远离文字色的方向微调
  const away = (): string => (relativeLuminance(ink) > 0.4 ? '#000000' : '#ffffff');
  for (let i = 0; i < 8 && contrastRatio(ink, strong) < 4.5; i += 1) strong = mixHex(strong, away(), 0.06);
  for (let i = 0; i < 8 && contrastRatio(ink, top) < 4.5; i += 1) top = mixHex(top, away(), 0.06);
  ink = readableInk(mixHex(top, strong, 0.5), ['#ffffff', '#000000']);
  for (let i = 0; i < 8 && contrastRatio(ink, strong) < 4.5; i += 1) strong = mixHex(strong, away(), 0.06);
  for (let i = 0; i < 8 && contrastRatio(ink, top) < 4.5; i += 1) top = mixHex(top, away(), 0.06);
  return { base, top, strong, ink, soft: rgba(raw, 0.18), raw };
}