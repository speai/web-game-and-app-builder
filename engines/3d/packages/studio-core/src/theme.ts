// Studio 的外观基线：6 套 UI 主题 × 4 套调色预设。
// UI 主题 token 与 @games3d/render 的 UI_THEMES 数值一致（单测 test/core.test.ts 做逐字段对照，防止两处漂移）；
// 调色预设在 Studio 里以 canvas 级 CSS 调色（filter）落地，不改各旗舰手工调好的场馆灯光。

export type ThemeKey = 'cream' | 'noir' | 'mint' | 'sakura' | 'midnight' | 'ember';
export type StylePackKey = 'natural' | 'neon' | 'dusk' | 'film';

export const THEME_KEYS: readonly ThemeKey[] = ['cream', 'noir', 'mint', 'sakura', 'midnight', 'ember'];
export const STYLE_PACK_KEYS: readonly StylePackKey[] = ['natural', 'neon', 'dusk', 'film'];

export interface ThemeTokens {
  key: ThemeKey;
  label: string;
  labelEn: string;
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

export const STUDIO_THEMES: Readonly<Record<ThemeKey, ThemeTokens>> = {
  cream: {
    key: 'cream',
    label: '奶油',
    labelEn: 'Cream',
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
    labelEn: 'Noir',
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
    labelEn: 'Mint',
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
    labelEn: 'Sakura',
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
    labelEn: 'Midnight',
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
    labelEn: 'Ember',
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

export interface StylePackMeta {
  key: StylePackKey;
  label: string;
  labelEn: string;
  description: string;
  descriptionEn: string;
  /** 作用在 canvas 上的 CSS 调色；natural 不改画面 */
  canvasFilter: string;
  /** 桌面预览卡片上的 demo 色带（CSS gradient 用） */
  swatch: readonly [string, string, string];
}

export const STUDIO_STYLE_PACKS: Readonly<Record<StylePackKey, StylePackMeta>> = {
  natural: {
    key: 'natural',
    label: '自然',
    labelEn: 'Natural',
    description: '保留各旗舰手工校准的原始光照与色彩，不做二次调色。',
    descriptionEn: 'Keeps the hand-tuned native lighting and color of each flagship.',
    canvasFilter: 'none',
    swatch: ['#bfd9e8', '#7fbfa8', '#3d6b8c'],
  },
  neon: {
    key: 'neon',
    label: '霓虹',
    labelEn: 'Neon',
    description: '高饱和 + 高对比，霓虹高光更亮、夜色更浓。',
    descriptionEn: 'Higher saturation and contrast for punchier neon highlights.',
    canvasFilter: 'saturate(1.32) contrast(1.08) brightness(1.02)',
    swatch: ['#0a0820', '#38e8ff', '#ff4fa3'],
  },
  dusk: {
    key: 'dusk',
    label: '暮色',
    labelEn: 'Dusk',
    description: '暖调夕照轻微偏向琥珀与紫红，适合黄昏与街灯氛围。',
    descriptionEn: 'Warm amber-violet bias for sunset and street-light moods.',
    canvasFilter: 'sepia(0.14) saturate(1.18) contrast(1.04) brightness(0.97) hue-rotate(-4deg)',
    swatch: ['#2a1d3d', '#ff9a5c', '#8a7dff'],
  },
  film: {
    key: 'film',
    label: '胶片',
    labelEn: 'Film',
    description: '降饱和 + 轻褪色 + 提对比，接近复古胶片调性。',
    descriptionEn: 'Desaturated, softly faded and contrasty vintage film look.',
    canvasFilter: 'sepia(0.26) saturate(0.84) contrast(1.08) brightness(0.96)',
    swatch: ['#3c3a36', '#d8c8a8', '#8a7a60'],
  },
};

export function isThemeKey(v: unknown): v is ThemeKey {
  return typeof v === 'string' && (THEME_KEYS as readonly string[]).includes(v);
}

export function isStylePackKey(v: unknown): v is StylePackKey {
  return typeof v === 'string' && (STYLE_PACK_KEYS as readonly string[]).includes(v);
}