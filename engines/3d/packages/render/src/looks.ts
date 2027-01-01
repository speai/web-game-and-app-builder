// 外观基线：6 套 UI 主题（cream / noir / mint / sakura / midnight / ember）× 4 套 3D 调色光照预设（natural / neon / dusk / film）= 24 种外观。
// 调色预设只改光、雾、曝光、Bloom 与强调色，不改模型与贴图（docs/01 §8）。

export type ThemeKey = 'cream' | 'noir' | 'mint' | 'sakura' | 'midnight' | 'ember';
export type StylePackKey = 'natural' | 'neon' | 'dusk' | 'film';

export interface ThemeTokens {
  key: ThemeKey;
  label: string;
  mode: 'light' | 'dark';
  /** 页面背景 */
  bg: string;
  /** 卡片 / 面板表面 */
  surface: string;
  /** 主文字 */
  ink: string;
  /** 次级文字 */
  inkSoft: string;
  /** 强调色（主按钮 / 焦点环） */
  accent: string;
  /** 强调色上的文字色 */
  accentInk: string;
  /** 警示 / 高光色 */
  highlight: string;
  /** 边框 */
  line: string;
}

export const THEME_KEYS: readonly ThemeKey[] = ['cream', 'noir', 'mint', 'sakura', 'midnight', 'ember'];
export const STYLE_PACK_KEYS: readonly StylePackKey[] = ['natural', 'neon', 'dusk', 'film'];

export const UI_THEMES: Readonly<Record<ThemeKey, ThemeTokens>> = {
  cream: {
    key: 'cream',
    label: '奶油',
    mode: 'light',
    bg: '#fbf5e9',
    surface: '#fffdf8',
    ink: '#2b241c',
    inkSoft: '#6a5e4f',
    accent: '#e5683a',
    accentInk: '#ffffff',
    highlight: '#f2c14e',
    line: '#e7dcc8',
  },
  noir: {
    key: 'noir',
    label: '黑金',
    mode: 'dark',
    bg: '#101114',
    surface: '#1a1c22',
    ink: '#f5efe4',
    inkSoft: '#a8a296',
    accent: '#e7b34c',
    accentInk: '#17140d',
    highlight: '#63d2c4',
    line: '#2c2f38',
  },
  mint: {
    key: 'mint',
    label: '薄荷',
    mode: 'light',
    bg: '#eefaf5',
    surface: '#ffffff',
    ink: '#12302a',
    inkSoft: '#4e6f67',
    accent: '#12a37f',
    accentInk: '#ffffff',
    highlight: '#ffb454',
    line: '#cdebe0',
  },
  sakura: {
    key: 'sakura',
    label: '樱粉',
    mode: 'light',
    bg: '#fff3f6',
    surface: '#ffffff',
    ink: '#3a1f2a',
    inkSoft: '#7c5a67',
    accent: '#e45886',
    accentInk: '#ffffff',
    highlight: '#7ac6e8',
    line: '#f4d7e0',
  },
  midnight: {
    key: 'midnight',
    label: '午夜',
    mode: 'dark',
    bg: '#070b18',
    surface: '#111a33',
    ink: '#eef3ff',
    inkSoft: '#97a4c7',
    accent: '#38e8ff',
    accentInk: '#04202a',
    highlight: '#ff9a3d',
    line: '#223056',
  },
  ember: {
    key: 'ember',
    label: '余烬',
    mode: 'dark',
    bg: '#1a0f0b',
    surface: '#2a1812',
    ink: '#ffeede',
    inkSoft: '#c7a38e',
    accent: '#ff7a2f',
    accentInk: '#241005',
    highlight: '#ffd166',
    line: '#43271d',
  },
};

export interface StylePack {
  key: StylePackKey;
  label: string;
  /** ACES 色调映射曝光 */
  exposure: number;
  /** 环境贴图强度 */
  environmentIntensity: number;
  background: number;
  fog: { color: number; density: number };
  keyLight: { color: number; intensity: number; position: readonly [number, number, number] };
  hemiLight: { sky: number; ground: number; intensity: number };
  rimLight: { color: number; intensity: number; position: readonly [number, number, number] };
  bloom: { strength: number; radius: number; threshold: number };
  /** 0..1 色彩饱和度提示（供模板后处理 / UI 预览描述用） */
  saturation: number;
}

export const STYLE_PACKS: Readonly<Record<StylePackKey, StylePack>> = {
  natural: {
    key: 'natural',
    label: '自然',
    exposure: 1.0,
    environmentIntensity: 0.9,
    background: 0xbfd9e8,
    fog: { color: 0xcfe2ec, density: 0.012 },
    keyLight: { color: 0xfff4e0, intensity: 2.6, position: [6, 10, 6] },
    hemiLight: { sky: 0xdcefff, ground: 0x7a6a52, intensity: 0.8 },
    rimLight: { color: 0xffe6c0, intensity: 0.9, position: [-5, 4, -6] },
    bloom: { strength: 0.22, radius: 0.4, threshold: 0.85 },
    saturation: 0.5,
  },
  neon: {
    key: 'neon',
    label: '霓虹',
    exposure: 1.15,
    environmentIntensity: 0.75,
    background: 0x0a0820,
    fog: { color: 0x1b1240, density: 0.02 },
    keyLight: { color: 0x38e8ff, intensity: 3.0, position: [5, 8, 5] },
    hemiLight: { sky: 0x5b4bff, ground: 0x1a0b25, intensity: 0.7 },
    rimLight: { color: 0xff4fa3, intensity: 2.2, position: [-5, 5, -6] },
    bloom: { strength: 0.55, radius: 0.55, threshold: 0.72 },
    saturation: 0.85,
  },
  dusk: {
    key: 'dusk',
    label: '暮色',
    exposure: 1.05,
    environmentIntensity: 0.8,
    background: 0x2a1d3d,
    fog: { color: 0x4a2f52, density: 0.016 },
    keyLight: { color: 0xff9a5c, intensity: 2.8, position: [7, 5, 4] },
    hemiLight: { sky: 0x8a7dff, ground: 0x3a2230, intensity: 0.75 },
    rimLight: { color: 0xffd28a, intensity: 1.6, position: [-4, 4, -7] },
    bloom: { strength: 0.42, radius: 0.5, threshold: 0.78 },
    saturation: 0.7,
  },
  film: {
    key: 'film',
    label: '胶片',
    exposure: 0.92,
    environmentIntensity: 0.85,
    background: 0x2b2b2a,
    fog: { color: 0x3c3a36, density: 0.018 },
    keyLight: { color: 0xffe9c9, intensity: 2.4, position: [6, 8, 5] },
    hemiLight: { sky: 0xd8d2c4, ground: 0x4a4238, intensity: 0.65 },
    rimLight: { color: 0xbfd4ff, intensity: 1.0, position: [-5, 5, -5] },
    bloom: { strength: 0.3, radius: 0.45, threshold: 0.82 },
    saturation: 0.35,
  },
};

export interface Look {
  id: string;
  theme: ThemeKey;
  stylePack: StylePackKey;
  themeTokens: ThemeTokens;
  style: StylePack;
}

export function getLook(theme: ThemeKey, stylePack: StylePackKey): Look {
  const tokens = UI_THEMES[theme];
  const style = STYLE_PACKS[stylePack];
  if (!tokens) throw new RangeError(`unknown theme: ${String(theme)}`);
  if (!style) throw new RangeError(`unknown stylePack: ${String(stylePack)}`);
  return {
    id: `${theme}.${stylePack}`,
    theme,
    stylePack,
    themeTokens: tokens,
    style,
  };
}

/** 24 种外观基线（6 × 4），顺序稳定 */
export function listLooks(): Look[] {
  const looks: Look[] = [];
  for (const theme of THEME_KEYS) {
    for (const stylePack of STYLE_PACK_KEYS) {
      looks.push(getLook(theme, stylePack));
    }
  }
  return looks;
}