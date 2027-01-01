/**
 * SpecForge Web 应用运行时套件（app-kit 最小核心）：
 * - 主题调色板（午夜 / 纸白 / 松林）→ CSS 变量；
 * - 统一的 `appShell()`：内联全部 CSS/JS、无远程脚本、无远程字体、无外部请求；
 * - 安全的 HTML / JSON 注入辅助；
 * - 每个应用生成一份可独立打开的完整 HTML（预览与导出同源）。
 */

export interface WebTheme {
  id: string;
  label: string;
  labelEn: string;
  bg: string;
  surface: string;
  surface2: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  accentInk: string;
  dark: boolean;
}

export const WEB_THEMES: readonly WebTheme[] = [
  {
    id: 'midnight',
    label: '午夜',
    labelEn: 'Midnight',
    bg: '#0d1020',
    surface: '#171c33',
    surface2: '#222949',
    ink: '#f3f5ff',
    muted: '#a8b0d0',
    line: 'rgba(255,255,255,.12)',
    accent: '#8aa4ff',
    accentInk: '#0b1024',
    dark: true,
  },
  {
    id: 'paper',
    label: '纸白',
    labelEn: 'Paper',
    bg: '#f5f0e6',
    surface: '#fffdf8',
    surface2: '#ebe3d3',
    ink: '#231d15',
    muted: '#6d6354',
    line: 'rgba(35,29,21,.14)',
    accent: '#c4561f',
    accentInk: '#fffaf2',
    dark: false,
  },
  {
    id: 'forest',
    label: '松林',
    labelEn: 'Forest',
    bg: '#0c1d17',
    surface: '#142b22',
    surface2: '#1d3a2e',
    ink: '#effbf4',
    muted: '#9dbdae',
    line: 'rgba(255,255,255,.12)',
    accent: '#62d49c',
    accentInk: '#062015',
    dark: true,
  },
];

export function themeOf(id: string): WebTheme {
  return WEB_THEMES.find((t) => t.id === id) ?? (WEB_THEMES[0] as WebTheme);
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 把值安全序列化为可嵌入 `<script>` 的 JSON（转义 `<`、`>`、`&` 与行分隔符）。 */
export function jsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function baseCss(theme: WebTheme): string {
  return `
:root{--bg:${theme.bg};--surface:${theme.surface};--surface2:${theme.surface2};--ink:${theme.ink};--muted:${theme.muted};--line:${theme.line};--brand:${theme.accent};--on-brand:${theme.accentInk};--radius:18px;color-scheme:${theme.dark ? 'dark' : 'light'}}
*{box-sizing:border-box}
html,body{margin:0;padding:0;min-height:100%}
body{font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;background:radial-gradient(1200px 700px at 85% -10%,color-mix(in srgb,var(--brand) 22%,transparent),transparent 60%),var(--bg);color:var(--ink);line-height:1.5;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;min-height:100vh}
button,input,select,textarea{font:inherit;color:inherit}
button{cursor:pointer;background:none;border:0}
button:disabled{cursor:not-allowed;opacity:.55}
:focus-visible{outline:2px solid var(--brand);outline-offset:2px}
::selection{background:color-mix(in srgb,var(--brand) 40%,transparent)}
.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.skip-link{position:absolute;left:12px;top:-48px;background:var(--brand);color:var(--on-brand);padding:8px 14px;border-radius:10px;z-index:50;transition:top .15s}
.skip-link:focus{top:12px}
@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation-duration:.001ms!important;animation-iteration-count:1!important;transition-duration:.001ms!important;scroll-behavior:auto!important}}
`.trim();
}

export interface AppShellOptions {
  lang: 'zh' | 'en';
  title: string;
  theme: WebTheme;
  css: string;
  body: string;
  script: string;
  extraHead?: string;
}

/** 生成完整单文件 HTML：CSS/JS 全部内联，无任何远程请求，可直接 file:// 打开。 */
export function appShell(opts: AppShellOptions): string {
  const lang = opts.lang === 'en' ? 'en' : 'zh-CN';
  const t = opts.theme;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="generator" content="SpecForge Web Apps" />
<meta name="theme-color" content="${escapeHtml(t.bg)}" />
<meta name="color-scheme" content="${t.dark ? 'dark' : 'light'}" />
<title>${escapeHtml(opts.title)}</title>
<style>
${baseCss(t)}
${opts.css}
</style>
${opts.extraHead ?? ''}
</head>
<body>
${opts.body}
<script>
(() => {
'use strict';
${opts.script}
})();
</script>
</body>
</html>
`;
}

/** 生成 HTML 内嵌的「应用内导出」通用提示文案（不参与工作台 chrome，仅作为运行时兜底提示）。 */
export function creditLine(lang: 'zh' | 'en', name: string): string {
  return lang === 'en'
    ? `<footer class="sf-credit">Built with SpecForge · ${escapeHtml(name)} · self-contained &amp; offline-ready</footer>`
    : `<footer class="sf-credit">由 SpecForge 造游工坊生成 · ${escapeHtml(name)} · 自包含、可离线</footer>`;
}

export function creditCss(): string {
  return `.sf-credit{margin:22px auto 0;max-width:1040px;padding:0 16px 22px;text-align:center;font-size:11.5px;letter-spacing:.04em;color:var(--muted);opacity:.8}`;
}
