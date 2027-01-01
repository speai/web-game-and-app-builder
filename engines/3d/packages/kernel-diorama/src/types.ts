// kernel-diorama 类型与静态目录（小岛沙盘 / Tiny Isle · 旗舰 08 · 0.13.0）。
// 本文件只放常量与类型：物品目录、地形、尺寸、天气、每日主题模板。
// 内核零全局时钟（compliance 门禁）：需要当前时间的地方一律由调用方传 Date / dayKey。

export type Terrain = 'grass' | 'sand' | 'water' | 'rock' | 'path';
export const DIORAMA_TERRAINS: readonly Terrain[] = ['grass', 'sand', 'water', 'rock', 'path'];

export type Weather = 'clear' | 'rain' | 'snow' | 'fog';
export const DIORAMA_WEATHERS: readonly Weather[] = ['clear', 'rain', 'snow', 'fog'];

export type DioramaMode = 'free' | 'daily' | 'photo';
export const DIORAMA_MODES: readonly DioramaMode[] = ['free', 'daily', 'photo'];

export type ItemCategory = 'building' | 'plant' | 'prop';
export const ITEM_CATEGORIES: readonly ItemCategory[] = ['building', 'plant', 'prop'];

export const DIORAMA_SIZES: readonly number[] = [7, 9, 11];
export const DIORAMA_MIN_SIZE = 7;
export const DIORAMA_MAX_SIZE = 11;
/** 每日主题固定 9×9 */
export const DIORAMA_DAILY_SIZE = 9;
export const DIORAMA_DEFAULT_SEED = 20261028;
export const DIORAMA_MAX_UNDO = 64;
export const DIORAMA_SAVE_MAX_BYTES = 16384;
/** 存档二进制格式版本（1 字节头 0xD0 | ver） */
export const DIORAMA_SAVE_VERSION = 1;
/** 每日主题模板数量 */
export const DIORAMA_THEME_COUNT = 12;

export interface ItemDef {
  id: string;
  cat: ItemCategory;
  name: string;
  nameEn: string;
  /** 允许摆放的地形（可多个） */
  terrain: readonly Terrain[];
  /** 一句话美术描述（UI 提示 / 文档共用） */
  blurb: string;
}

/**
 * 24 件可摆放物品（与 apps/diorama/public/assets/models/<id>.glb 一一对应）。
 * 建筑 8 / 植被 8 / 装饰 8。
 */
export const DIORAMA_ITEMS: readonly ItemDef[] = [
  // ---- 建筑 8 ----
  { id: 'house-cottage', cat: 'building', name: '奶油小屋', nameEn: 'Cream Cottage', terrain: ['grass'], blurb: '奶油墙面 + 珊瑚屋顶的圆润小屋' },
  { id: 'house-cabin', cat: 'building', name: '尖顶木屋', nameEn: 'A-Frame Cabin', terrain: ['grass'], blurb: '陡峭人字顶 + 暖光窗的木屋' },
  { id: 'windmill', cat: 'building', name: '风车', nameEn: 'Windmill', terrain: ['grass'], blurb: '四叶风车塔，叶片可缓缓转动' },
  { id: 'lighthouse', cat: 'building', name: '灯塔', nameEn: 'Lighthouse', terrain: ['grass', 'rock'], blurb: '红白条纹灯塔，放水边有额外加分' },
  { id: 'tower-stone', cat: 'building', name: '石塔', nameEn: 'Stone Tower', terrain: ['grass'], blurb: '雉堞塔顶的圆石塔' },
  { id: 'chapel', cat: 'building', name: '小教堂', nameEn: 'Little Chapel', terrain: ['grass'], blurb: '尖钟楼 + 彩色花窗的白色小教堂' },
  { id: 'cafe', cat: 'building', name: '咖啡屋', nameEn: 'Harbor Cafe', terrain: ['grass'], blurb: '条纹遮阳篷 + 露天小圆桌' },
  { id: 'barn', cat: 'building', name: '谷仓', nameEn: 'Red Barn', terrain: ['grass'], blurb: '红色谷仓 + 白色叉门 + 小筒仓' },
  // ---- 植被 8 ----
  { id: 'tree-pine', cat: 'plant', name: '松树', nameEn: 'Pine Tree', terrain: ['grass'], blurb: '三层圆锥松枝 + 棕色树干' },
  { id: 'tree-oak', cat: 'plant', name: '橡树', nameEn: 'Oak Tree', terrain: ['grass'], blurb: '圆团树冠的阔叶橡树' },
  { id: 'tree-sakura', cat: 'plant', name: '樱花树', nameEn: 'Sakura Tree', terrain: ['grass'], blurb: '粉色花冠 + 飘落花瓣' },
  { id: 'tree-palm', cat: 'plant', name: '棕榈', nameEn: 'Palm Tree', terrain: ['sand'], blurb: '弯干 + 宽叶，只长在沙滩' },
  { id: 'tree-birch', cat: 'plant', name: '白桦', nameEn: 'Birch Tree', terrain: ['grass'], blurb: '白桦细干 + 鹅黄嫩叶' },
  { id: 'bush', cat: 'plant', name: '灌木丛', nameEn: 'Bush', terrain: ['grass'], blurb: '三团叠翠的小灌木' },
  { id: 'flowers', cat: 'plant', name: '花丛', nameEn: 'Flower Patch', terrain: ['grass'], blurb: '多色小花 + 绿叶簇' },
  { id: 'reeds', cat: 'plant', name: '芦苇', nameEn: 'Reeds', terrain: ['water', 'sand'], blurb: '水边香蒲与细长叶' },
  // ---- 装饰 8 ----
  { id: 'dock', cat: 'prop', name: '栈桥', nameEn: 'Wooden Dock', terrain: ['water'], blurb: '木桩 + 木板栈桥，需紧邻陆地' },
  { id: 'boat', cat: 'prop', name: '小帆船', nameEn: 'Sailboat', terrain: ['water'], blurb: '白帆小船，停在栈桥旁最搭' },
  { id: 'rock-s', cat: 'prop', name: '礁石', nameEn: 'Reef Rock', terrain: ['water', 'sand'], blurb: '带浪花的低矮礁石' },
  { id: 'rock-l', cat: 'prop', name: '巨石', nameEn: 'Boulder', terrain: ['rock', 'sand', 'grass'], blurb: '长着青苔的大石块' },
  { id: 'fence', cat: 'prop', name: '栅栏', nameEn: 'Fence', terrain: ['grass', 'path'], blurb: '白色双横杆小栅栏' },
  { id: 'bench', cat: 'prop', name: '长椅', nameEn: 'Bench', terrain: ['grass', 'path'], blurb: '木条长椅 + 铁艺椅脚' },
  { id: 'lamp', cat: 'prop', name: '路灯', nameEn: 'Street Lamp', terrain: ['grass', 'path'], blurb: '暖光玻璃灯罩，夜晚会亮起' },
  { id: 'well', cat: 'prop', name: '水井', nameEn: 'Stone Well', terrain: ['grass'], blurb: '石砌圆井 + 小木顶' },
];

export const DIORAMA_ITEM_IDS: readonly string[] = DIORAMA_ITEMS.map((d) => d.id);
export const DIORAMA_ITEM_MAP: Readonly<Record<string, ItemDef>> = Object.freeze(
  Object.fromEntries(DIORAMA_ITEMS.map((d) => [d.id, d])),
);
export const DIORAMA_ITEM_INDEX: Readonly<Record<string, number>> = Object.freeze(
  Object.fromEntries(DIORAMA_ITEMS.map((d, i) => [d.id, i])),
);

export function itemDef(id: string): ItemDef | null {
  return DIORAMA_ITEM_MAP[id] ?? null;
}

export function itemsByCategory(cat: ItemCategory): readonly ItemDef[] {
  return DIORAMA_ITEMS.filter((d) => d.cat === cat);
}

/** 单个沙盘允许摆放的物品上限：7×7 → 24，9×9 → 36，11×11 → 48 */
export function maxItemsFor(size: number): number {
  if (size <= 7) return 24;
  if (size <= 9) return 36;
  return 48;
}

// ---------------------------------------------------------------------------
// 每日主题
// ---------------------------------------------------------------------------

export interface ThemeGoal {
  kind: 'category' | 'item';
  /** category 时为 building / plant / prop；item 时为物品 id */
  key: string;
  count: number;
}

export interface DailyTheme {
  /** 模板下标 0..11（存档里只写 1 字节） */
  index: number;
  id: string;
  title: string;
  titleEn: string;
  desc: string;
  descEn: string;
  /** 该主题生成的岛形种子 */
  seed: number;
  goals: readonly ThemeGoal[];
}

interface ThemeTemplate {
  id: string;
  title: string;
  titleEn: string;
  desc: string;
  descEn: string;
  seed: number;
  goals: readonly ThemeGoal[];
}

export const DIORAMA_THEMES: readonly ThemeTemplate[] = [
  {
    id: 'seaside-town', title: '海风小镇', titleEn: 'Seaside Town',
    desc: '灯塔、海滨小屋、棕榈与栈桥', descEn: 'A lighthouse, cottages, palms and a wooden dock',
    seed: 1101,
    goals: [
      { kind: 'item', key: 'lighthouse', count: 1 },
      { kind: 'category', key: 'building', count: 3 },
      { kind: 'item', key: 'tree-palm', count: 2 },
      { kind: 'category', key: 'prop', count: 2 },
    ],
  },
  {
    id: 'sakura-village', title: '樱花村落', titleEn: 'Sakura Village',
    desc: '三株樱花、两座小屋、一张长椅', descEn: 'Three sakura trees, two cottages and a bench',
    seed: 1102,
    goals: [
      { kind: 'item', key: 'tree-sakura', count: 3 },
      { kind: 'item', key: 'house-cottage', count: 2 },
      { kind: 'item', key: 'bench', count: 1 },
    ],
  },
  {
    id: 'pine-camp', title: '松林营地', titleEn: 'Pine Camp',
    desc: '四株松树围着水井与路灯', descEn: 'Four pines around a well and a lamp',
    seed: 1103,
    goals: [
      { kind: 'item', key: 'tree-pine', count: 4 },
      { kind: 'item', key: 'well', count: 1 },
      { kind: 'item', key: 'lamp', count: 1 },
    ],
  },
  {
    id: 'tower-legend', title: '石塔传说', titleEn: 'Tower Legend',
    desc: '石塔、两块巨石与白桦林', descEn: 'A stone tower, two boulders and birches',
    seed: 1104,
    goals: [
      { kind: 'item', key: 'tower-stone', count: 1 },
      { kind: 'item', key: 'rock-l', count: 2 },
      { kind: 'item', key: 'tree-birch', count: 2 },
      { kind: 'category', key: 'building', count: 2 },
    ],
  },
  {
    id: 'farmstead', title: '田园农庄', titleEn: 'Farmstead',
    desc: '谷仓 + 风车 + 木屋的田园三件套', descEn: 'Barn, windmill and cabin on the meadow',
    seed: 1105,
    goals: [
      { kind: 'item', key: 'barn', count: 1 },
      { kind: 'item', key: 'windmill', count: 1 },
      { kind: 'item', key: 'house-cabin', count: 1 },
      { kind: 'category', key: 'plant', count: 4 },
    ],
  },
  {
    id: 'harbor-bay', title: '海湾码头', titleEn: 'Harbor Bay',
    desc: '两座栈桥、两艘帆船与一间咖啡屋', descEn: 'Two docks, two sailboats and a harbour cafe',
    seed: 1106,
    goals: [
      { kind: 'item', key: 'dock', count: 2 },
      { kind: 'item', key: 'boat', count: 2 },
      { kind: 'item', key: 'cafe', count: 1 },
      { kind: 'category', key: 'prop', count: 4 },
    ],
  },
  {
    id: 'chapel-bells', title: '圣堂钟声', titleEn: 'Chapel Bells',
    desc: '小教堂、两株橡树与两丛花', descEn: 'A little chapel, two oaks and flower patches',
    seed: 1107,
    goals: [
      { kind: 'item', key: 'chapel', count: 1 },
      { kind: 'item', key: 'tree-oak', count: 2 },
      { kind: 'item', key: 'flowers', count: 2 },
    ],
  },
  {
    id: 'lantern-walk', title: '灯影栈道', titleEn: 'Lantern Walk',
    desc: '四盏路灯、三段栅栏与两张长椅', descEn: 'Four lamps, three fences and two benches',
    seed: 1108,
    goals: [
      { kind: 'item', key: 'lamp', count: 4 },
      { kind: 'item', key: 'fence', count: 3 },
      { kind: 'item', key: 'bench', count: 2 },
    ],
  },
  {
    id: 'secret-garden', title: '秘境花园', titleEn: 'Secret Garden',
    desc: '花丛、樱花、灌木与长椅', descEn: 'Flowers, sakura, bushes and a bench',
    seed: 1109,
    goals: [
      { kind: 'item', key: 'flowers', count: 3 },
      { kind: 'item', key: 'tree-sakura', count: 1 },
      { kind: 'item', key: 'bush', count: 2 },
      { kind: 'item', key: 'bench', count: 1 },
    ],
  },
  {
    id: 'windmill-ranch', title: '风车牧场', titleEn: 'Windmill Ranch',
    desc: '两座风车 + 谷仓 + 栅栏的牧场', descEn: 'Two windmills, a barn and fences',
    seed: 1110,
    goals: [
      { kind: 'item', key: 'windmill', count: 2 },
      { kind: 'item', key: 'barn', count: 1 },
      { kind: 'item', key: 'fence', count: 2 },
      { kind: 'category', key: 'plant', count: 4 },
    ],
  },
  {
    id: 'starlit-isle', title: '星夜小岛', titleEn: 'Starlit Isle',
    desc: '灯塔守望、两盏路灯与两条长椅', descEn: 'A lighthouse, two lamps and two benches',
    seed: 1111,
    goals: [
      { kind: 'item', key: 'lighthouse', count: 1 },
      { kind: 'item', key: 'lamp', count: 2 },
      { kind: 'item', key: 'bench', count: 2 },
      { kind: 'category', key: 'building', count: 2 },
    ],
  },
  {
    id: 'lakeside-hamlet', title: '湖心村落', titleEn: 'Lakeside Hamlet',
    desc: '水井、两座奶油小屋、橡树与栈桥', descEn: 'A well, two cottages, oaks and a dock',
    seed: 1112,
    goals: [
      { kind: 'item', key: 'well', count: 1 },
      { kind: 'item', key: 'house-cottage', count: 2 },
      { kind: 'item', key: 'tree-oak', count: 2 },
      { kind: 'item', key: 'dock', count: 1 },
    ],
  },
];

// ---------------------------------------------------------------------------
// 运行期状态
// ---------------------------------------------------------------------------

export interface PlacedItem {
  id: number;
  item: string;
  x: number;
  y: number;
  /** 0..3，每档 90°（绕 Y 轴） */
  rot: number;
}

export type DioramaEvent =
  | { type: 'place'; item: string; x: number; y: number; rot: number; id: number }
  | { type: 'remove'; item: string; x: number; y: number; id: number }
  | { type: 'rotate'; item: string; x: number; y: number; id: number; rot: number }
  | { type: 'weather'; weather: Weather }
  | { type: 'time'; timeOfDay: number }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'reset' }
  | { type: 'themeComplete'; themeId: string }
  | { type: 'import' };

export interface DioramaSnapshot {
  items: PlacedItem[];
  weather: Weather;
  timeOfDay: number;
}

export interface DioramaState {
  mode: DioramaMode;
  size: number;
  seed: number;
  terrain: Terrain[];
  items: PlacedItem[];
  nextId: number;
  weather: Weather;
  timeOfDay: number;
  autoCycle: boolean;
  dayKey: string | null;
  theme: DailyTheme | null;
  events: DioramaEvent[];
  undoStack: DioramaSnapshot[];
  redoStack: DioramaSnapshot[];
  themeCompleteAnnounced: boolean;
}

export type PlaceFailReason = 'unknown-item' | 'out-of-bounds' | 'terrain' | 'occupied' | 'limit';

export interface PlaceCheck {
  ok: boolean;
  reason?: PlaceFailReason;
}

export const WEATHER_INFO: Readonly<Record<Weather, { name: string; nameEn: string }>> = {
  clear: { name: '晴朗', nameEn: 'Clear' },
  rain: { name: '细雨', nameEn: 'Rain' },
  snow: { name: '飘雪', nameEn: 'Snow' },
  fog: { name: '薄雾', nameEn: 'Fog' },
};

export const CATEGORY_INFO: Readonly<Record<ItemCategory, { name: string; nameEn: string }>> = {
  building: { name: '建筑', nameEn: 'Buildings' },
  plant: { name: '植被', nameEn: 'Plants' },
  prop: { name: '装饰', nameEn: 'Props' },
};