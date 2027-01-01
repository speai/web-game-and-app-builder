// kernel-room-decor 类型与静态常量（房间装扮 / Cozy Room · 旗舰 16 · 0.24.0）。
// 本文件只放常量与类型：网格 / 墙面槽位 / 壁纸与地板 / 家具目录 / 主题任务 / 存档上限。
// 内核零全局时钟（compliance 门禁）：日期由调用方传 dayKey 或 Date（dailyKeyFor）。

export type RoomMode = 'free' | 'task' | 'daily';
export const ROOM_MODES: readonly RoomMode[] = ['free', 'task', 'daily'];

export type TimeOfDay = 'day' | 'night';
export const TIMES_OF_DAY: readonly TimeOfDay[] = ['day', 'night'];

export type StyleTag = 'cozy' | 'natural' | 'modern' | 'retro';
export const STYLE_TAGS: readonly StyleTag[] = ['cozy', 'natural', 'modern', 'retro'];
export const STYLE_LABELS: Readonly<Record<StyleTag, { zh: string; en: string }>> = {
  cozy: { zh: '暖居', en: 'Cozy' },
  natural: { zh: '自然', en: 'Natural' },
  modern: { zh: '现代', en: 'Modern' },
  retro: { zh: '复古', en: 'Retro' },
};

export type ItemCategory = 'seating' | 'table' | 'storage' | 'bed' | 'rug' | 'plant' | 'light' | 'wall';
export const ITEM_CATEGORIES: readonly ItemCategory[] = ['seating', 'table', 'storage', 'bed', 'rug', 'plant', 'light', 'wall'];
export const CATEGORY_LABELS: Readonly<Record<ItemCategory, { zh: string; en: string }>> = {
  seating: { zh: '座椅', en: 'Seating' },
  table: { zh: '桌几', en: 'Tables' },
  storage: { zh: '收纳', en: 'Storage' },
  bed: { zh: '床具', en: 'Bed' },
  rug: { zh: '地毯', en: 'Rugs' },
  plant: { zh: '绿植', en: 'Plants' },
  light: { zh: '灯具', en: 'Lighting' },
  wall: { zh: '墙面', en: 'Wall Decor' },
};

export type SlotKind = 'floor' | 'rug' | 'wall';

/** 房间地面 6 列 × 5 行（世界坐标 xz 平面），后墙 6 列 × 2 层（下 0 / 上 1）。 */
export const GRID_W = 6;
export const GRID_D = 5;
export const WALL_COLS = GRID_W;
export const WALL_TIERS = 2;

export const MAX_ITEMS = 40;
export const MAX_UNDO = 48;
export const SAVE_MAX_BYTES = 16384;
export const SAVE_VERSION = 1;

export interface WallpaperDef {
  id: string;
  name: string;
  nameEn: string;
  /** 墙面主色 / 饰条色 / 环境光色（app 端与 CSS 共用） */
  base: string;
  accent: string;
  glow: string;
}

export const WALLPAPERS: readonly WallpaperDef[] = [
  { id: 'cream', name: '奶油原木', nameEn: 'Cream Oak', base: '#efe3cf', accent: '#c99a63', glow: '#ffe2b8' },
  { id: 'sage', name: '鼠尾草花园', nameEn: 'Sage Garden', base: '#cfdcc8', accent: '#6f8f6a', glow: '#e4f0d2' },
  { id: 'dusk', name: '暮色蓝调', nameEn: 'Dusk Blue', base: '#6f88a8', accent: '#e0b07a', glow: '#b9cdf0' },
];

export interface FlooringDef {
  id: string;
  name: string;
  nameEn: string;
  base: string;
  accent: string;
}

export const FLOORINGS: readonly FlooringDef[] = [
  { id: 'oak', name: '暖橡木', nameEn: 'Warm Oak', base: '#c79a68', accent: '#8b6340' },
  { id: 'terrazzo', name: '奶油水磨石', nameEn: 'Cream Terrazzo', base: '#ddd3c2', accent: '#a89a86' },
  { id: 'walnut', name: '深胡桃木', nameEn: 'Walnut', base: '#7d5a3e', accent: '#4a3323' },
];

export interface ItemLight {
  /** 光源颜色（hex） */
  color: string;
  /** 0..1 相对强度 */
  intensity: number;
  /** 光源离地高度（米，app 端用） */
  height: number;
}

export interface ItemDef {
  id: string;
  name: string;
  nameEn: string;
  cat: ItemCategory;
  slot: SlotKind;
  /** 占地宽（列数） */
  w: number;
  /** 占地深（行数；墙面固定为 1 层） */
  d: number;
  /** 墙面物品固定所在层（0 下层 / 1 上层） */
  tier?: 0 | 1;
  /** 可换配色（hex，第 0 个为默认；≥3 个） */
  palette: readonly string[];
  tags: readonly StyleTag[];
  /** 任务预算价 */
  budget: number;
  /** 是否发光 / 灯具（参与灯光氛围评分） */
  light?: ItemLight;
  blurb: string;
}

export interface PlacedItem {
  uid: number;
  itemId: string;
  /** 地面 / 地毯：左下角格坐标 x 0..GRID_W-1、z 0..4；墙面：列 x 0..5、层 z 0..1 */
  x: number;
  z: number;
  /** 0..3（90° 递增；仅地面 / 地毯有效，旋转 90/270 交换宽深） */
  rot: 0 | 1 | 2 | 3;
  /** 配色下标 0..palette.length-1 */
  color: number;
}

export interface LayoutSnapshot {
  wallpaper: number;
  flooring: number;
  time: TimeOfDay;
  items: PlacedItem[];
}

export interface RoomState extends LayoutSnapshot {
  mode: RoomMode;
  /** 主题任务 id；自由模式为 null */
  taskId: string | null;
  /** 每日挑战日期键 YYYY-MM-DD */
  dayKey: string | null;
  selectedUid: number | null;
  nextUid: number;
  revision: number;
  undoStack: LayoutSnapshot[];
  redoStack: LayoutSnapshot[];
}

export type GoalKind = 'item' | 'category' | 'tag' | 'wallpaper' | 'flooring' | 'time' | 'light' | 'total' | 'wall' | 'plant' | 'rug';

export interface RoomGoal {
  kind: GoalKind;
  /** item=物品 id；category=分类；tag=风格；wallpaper/flooring=下标；time=day/night */
  key: string;
  count: number;
}

export interface RoomTask {
  id: string;
  index: number;
  title: string;
  titleEn: string;
  desc: string;
  descEn: string;
  /** 主风格（风格契合评分用） */
  style: StyleTag;
  /** 建议壁纸下标 */
  wallpaper: number;
  /** 建议地板下标 */
  flooring: number;
  /** 建议时段 */
  time: TimeOfDay;
  /** 预算上限 */
  budget: number;
  /** 三星分数线 */
  par: number;
  goals: readonly RoomGoal[];
  /** 每日挑战模板（true = 可被抽为每日） */
  daily: boolean;
}

export interface GoalProgress {
  goal: RoomGoal;
  have: number;
  need: number;
  done: boolean;
  /** 0..1 */
  ratio: number;
}

export interface RoomEvaluation {
  score: number;
  /** 0..3；任务模式未达标为 0 */
  stars: number;
  passed: boolean;
  breakdown: {
    goals: number;
    style: number;
    light: number;
    green: number;
    layout: number;
    budget: number;
  };
  maxBreakdown: {
    goals: number;
    style: number;
    light: number;
    green: number;
    layout: number;
    budget: number;
  };
  goals: GoalProgress[];
  spent: number;
  budget: number;
  overBudget: boolean;
  /** 当前主导风格（自由模式 = 数量最多的风格标签；任务模式 = 任务风格） */
  dominantStyle: StyleTag;
  styleMatches: number;
  itemCount: number;
  lightCount: number;
  plantCount: number;
  wallCount: number;
  rugCount: number;
  categoryCount: number;
  suggestions: string[];
}