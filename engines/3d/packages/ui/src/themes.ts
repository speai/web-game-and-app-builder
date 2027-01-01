// 6 套 UI 主题 tokens（与 @games3d/render 的 UI_THEMES 保持一致；一致性由 test/themes.test.ts 断言）。

export type ThemeKey = 'cream' | 'noir' | 'mint' | 'sakura' | 'midnight' | 'ember';
export const THEME_KEYS: readonly ThemeKey[] = ['cream', 'noir', 'mint', 'sakura', 'midnight', 'ember'];

export interface ThemeTokens {
  key: ThemeKey;
  label: string;
  mode: 'light' | 'dark';
  bg: string;
  surface: string;
  ink: string;
  inkSoft: string;
  accent: string;
  accentInk: string;
  highlight: string;
  line: string;
}

export const UI_THEMES: Readonly<Record<ThemeKey, ThemeTokens>> = {
  cream: { key: 'cream', label: '奶油', mode: 'light', bg: '#fbf5e9', surface: '#fffdf8', ink: '#2b241c', inkSoft: '#6a5e4f', accent: '#e5683a', accentInk: '#ffffff', highlight: '#f2c14e', line: '#e7dcc8' },
  noir: { key: 'noir', label: '黑金', mode: 'dark', bg: '#101114', surface: '#1a1c22', ink: '#f5efe4', inkSoft: '#a8a296', accent: '#e7b34c', accentInk: '#17140d', highlight: '#63d2c4', line: '#2c2f38' },
  mint: { key: 'mint', label: '薄荷', mode: 'light', bg: '#eefaf5', surface: '#ffffff', ink: '#12302a', inkSoft: '#4e6f67', accent: '#12a37f', accentInk: '#ffffff', highlight: '#ffb454', line: '#cdebe0' },
  sakura: { key: 'sakura', label: '樱粉', mode: 'light', bg: '#fff3f6', surface: '#ffffff', ink: '#3a1f2a', inkSoft: '#7c5a67', accent: '#e45886', accentInk: '#ffffff', highlight: '#7ac6e8', line: '#f4d7e0' },
  midnight: { key: 'midnight', label: '午夜', mode: 'dark', bg: '#070b18', surface: '#111a33', ink: '#eef3ff', inkSoft: '#97a4c7', accent: '#38e8ff', accentInk: '#04202a', highlight: '#ff9a3d', line: '#223056' },
  ember: { key: 'ember', label: '余烬', mode: 'dark', bg: '#1a0f0b', surface: '#2a1812', ink: '#ffeede', inkSoft: '#c7a38e', accent: '#ff7a2f', accentInk: '#241005', highlight: '#ffd166', line: '#43271d' },
};

/** 把主题 tokens 映射成 CSS 自定义属性名（不含 -- 前缀的键值表） */
export function themeToCssVars(theme: ThemeKey): Record<string, string> {
  const tokens = UI_THEMES[theme];
  if (!tokens) throw new RangeError(`unknown theme: ${String(theme)}`);
  return {
    '--bg': tokens.bg,
    '--surface': tokens.surface,
    '--ink': tokens.ink,
    '--ink-soft': tokens.inkSoft,
    '--accent': tokens.accent,
    '--accent-ink': tokens.accentInk,
    '--highlight': tokens.highlight,
    '--line': tokens.line,
  };
}

/** 把主题写到指定元素（data-theme + 内联 CSS 变量）；返回主题 key */
export function applyTheme(element: HTMLElement, theme: ThemeKey): ThemeKey {
  if (!UI_THEMES[theme]) throw new RangeError(`unknown theme: ${String(theme)}`);
  element.dataset.theme = theme;
  element.dataset.themeMode = UI_THEMES[theme].mode;
  for (const [name, value] of Object.entries(themeToCssVars(theme))) {
    element.style.setProperty(name, value);
  }
  return theme;
}

/** 跟随系统深浅色选默认主题（浅色 cream / 深色 midnight） */
export function preferredTheme(prefersDark: boolean, light: ThemeKey = 'cream', dark: ThemeKey = 'midnight'): ThemeKey {
  return prefersDark ? dark : light;
}