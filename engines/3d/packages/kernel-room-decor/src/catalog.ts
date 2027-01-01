// kernel-room-decor 家具目录：37 件原创家具 / 灯具 / 墙饰 / 绿植 / 地毯（与 apps/room-decor/public/assets/models/<id>.glb 一一对应）。
// 另有 1 个房间壳体模型 room-shell（地板 + 后墙 + 左侧窗墙，不进目录、不占槽位）。

import type { ItemCategory, ItemDef, StyleTag } from './types.js';

const WARM = '#ffd08a';

export const ROOM_ITEMS: readonly ItemDef[] = [
  // ---- 座椅 6 ----
  {
    id: 'sofa-cozy', name: '云朵沙发', nameEn: 'Cloud Sofa', cat: 'seating', slot: 'floor', w: 2, d: 1,
    palette: ['#c98f6b', '#8ea7a1', '#d9b25f', '#7d6b8f'], tags: ['cozy', 'modern'], budget: 180,
    blurb: '圆润宽扶手三人布艺沙发，坐下就不想起来',
  },
  {
    id: 'armchair', name: '单人扶手椅', nameEn: 'Armchair', cat: 'seating', slot: 'floor', w: 1, d: 1,
    palette: ['#b5533c', '#3f6b5c', '#c9a227', '#4a5a80'], tags: ['retro', 'cozy'], budget: 110,
    blurb: '高背复古扶手椅，配个落地灯刚刚好',
  },
  {
    id: 'beanbag', name: '懒人豆袋', nameEn: 'Beanbag', cat: 'seating', slot: 'floor', w: 1, d: 1,
    palette: ['#e0a458', '#7aa095', '#c76d7e', '#8a7fbd'], tags: ['cozy', 'retro'], budget: 70,
    blurb: '陷进去就不想起来的软糯豆袋',
  },
  {
    id: 'dining-chair', name: '曲木餐椅', nameEn: 'Bistro Chair', cat: 'seating', slot: 'floor', w: 1, d: 1,
    palette: ['#a86f4c', '#5f7a61', '#c9a227', '#3d4a5c'], tags: ['natural', 'retro'], budget: 40,
    blurb: '温润曲木靠背的经典餐椅',
  },
  {
    id: 'stool', name: '圆木凳', nameEn: 'Round Stool', cat: 'seating', slot: 'floor', w: 1, d: 1,
    palette: ['#c08a5e', '#6f8b7a', '#d9c7a3', '#4a4a55'], tags: ['natural', 'modern'], budget: 30,
    blurb: '三足圆凳，随手一摆就很自然',
  },
  {
    id: 'bench-window', name: '窗边长凳', nameEn: 'Window Bench', cat: 'seating', slot: 'floor', w: 2, d: 1,
    palette: ['#b98a62', '#7d9b8a', '#d6b98c', '#6b6f8a'], tags: ['natural', 'cozy'], budget: 100,
    blurb: '铺着软垫的双人长凳，晒太阳专用',
  },
  // ---- 桌几 6 ----
  {
    id: 'coffee-table', name: '圆角茶几', nameEn: 'Coffee Table', cat: 'table', slot: 'floor', w: 1, d: 1,
    palette: ['#c79a6b', '#8a9a8c', '#e3d2b4', '#5a6478'], tags: ['cozy', 'modern'], budget: 80,
    blurb: '圆角厚实桌面 + 细腿的客厅中心',
  },
  {
    id: 'dining-table', name: '原木餐桌', nameEn: 'Dining Table', cat: 'table', slot: 'floor', w: 2, d: 1,
    palette: ['#b98255', '#7f9a84', '#d8c3a0', '#4c5566'], tags: ['natural', 'cozy'], budget: 150,
    blurb: '能坐下四个人的长条原木餐桌',
  },
  {
    id: 'desk-study', name: '复古书桌', nameEn: 'Study Desk', cat: 'table', slot: 'floor', w: 2, d: 1,
    palette: ['#9c6b47', '#5e7d6a', '#c9a36b', '#404a5c'], tags: ['retro', 'natural'], budget: 130,
    blurb: '带抽屉与黄铜拉手的书房主角',
  },
  {
    id: 'side-table', name: '小边几', nameEn: 'Side Table', cat: 'table', slot: 'floor', w: 1, d: 1,
    palette: ['#c9a227', '#8fa3a0', '#d7b8a0', '#5b5f6e'], tags: ['modern', 'cozy'], budget: 45,
    blurb: '放杯咖啡和书的小圆几',
  },
  {
    id: 'bookshelf', name: '满墙书架', nameEn: 'Bookshelf', cat: 'table', slot: 'floor', w: 2, d: 1,
    palette: ['#8b5e3c', '#4f6f5f', '#b58a56', '#3e4658'], tags: ['retro', 'cozy'], budget: 140,
    blurb: '塞满彩色书脊的双列开放书架',
  },
  {
    id: 'tv-stand', name: '电视柜', nameEn: 'TV Console', cat: 'table', slot: 'floor', w: 2, d: 1,
    palette: ['#b58b63', '#7a8d86', '#d9c7a8', '#4a5266'], tags: ['modern', 'cozy'], budget: 120,
    blurb: '矮柜 + 平板电视 + 小音箱',
  },
  // ---- 收纳 3 ----
  {
    id: 'cabinet-low', name: '矮储物柜', nameEn: 'Low Cabinet', cat: 'storage', slot: 'floor', w: 2, d: 1,
    palette: ['#c7a274', '#7f9683', '#e2d3b6', '#565e73'], tags: ['modern', 'natural'], budget: 95,
    blurb: '藤编柜门矮柜，台面可放小物',
  },
  {
    id: 'cabinet-round', name: '圆角边柜', nameEn: 'Round Cabinet', cat: 'storage', slot: 'floor', w: 1, d: 1,
    palette: ['#b06a4e', '#50756a', '#c9a64b', '#485070'], tags: ['retro', 'modern'], budget: 75,
    blurb: '圆角单门床头边柜',
  },
  {
    id: 'wardrobe', name: '双门衣柜', nameEn: 'Wardrobe', cat: 'storage', slot: 'floor', w: 2, d: 1,
    palette: ['#cbb08a', '#809987', '#e4d6bb', '#5a6176'], tags: ['modern', 'natural'], budget: 140,
    blurb: '带顶线与圆拉手的双门衣柜',
  },
  // ---- 床具 1 ----
  {
    id: 'bed-cozy', name: '云感双人床', nameEn: 'Cozy Bed', cat: 'bed', slot: 'floor', w: 2, d: 2,
    palette: ['#d9a59a', '#8ea8c3', '#a9c2a2', '#e0c07a'], tags: ['cozy', 'modern'], budget: 220,
    blurb: '软包床头 + 蓬松被褥 + 两只枕头',
  },
  // ---- 地毯 3 ----
  {
    id: 'rug-round', name: '圆形羊毛毯', nameEn: 'Round Wool Rug', cat: 'rug', slot: 'rug', w: 3, d: 3,
    palette: ['#d8b58c', '#9db0a2', '#cb8f7d', '#7c88a8'], tags: ['cozy', 'natural'], budget: 80,
    blurb: '厚实圆毯，把客厅聚在一起',
  },
  {
    id: 'rug-rect', name: '几何长地毯', nameEn: 'Woven Rug', cat: 'rug', slot: 'rug', w: 3, d: 2,
    palette: ['#c76f52', '#4f7f76', '#d3a24c', '#6b5b8e'], tags: ['retro', 'cozy'], budget: 90,
    blurb: '手工几何纹样长毯',
  },
  {
    id: 'rug-checker', name: '格纹小毯', nameEn: 'Checker Rug', cat: 'rug', slot: 'rug', w: 2, d: 2,
    palette: ['#d9c7a6', '#88a29a', '#d59a86', '#7b84a8'], tags: ['modern', 'cozy'], budget: 60,
    blurb: '棋盘格小毯，床边或沙发前都合适',
  },
  // ---- 绿植 4 ----
  {
    id: 'monstera', name: '龟背竹', nameEn: 'Monstera', cat: 'plant', slot: 'floor', w: 1, d: 1,
    palette: ['#d9cbb4', '#c98b6b', '#8fa8a0', '#e6d7bd'], tags: ['natural', 'cozy'], budget: 55,
    blurb: '大叶龟背竹，客厅里的一抹绿',
  },
  {
    id: 'fiddle-leaf', name: '琴叶榕', nameEn: 'Fiddle Leaf Fig', cat: 'plant', slot: 'floor', w: 1, d: 1,
    palette: ['#d9cbb4', '#b98a62', '#6f8b7a', '#e3d2b4'], tags: ['natural', 'modern'], budget: 70,
    blurb: '高挑琴叶榕，撑起房间的垂直层次',
  },
  {
    id: 'cactus', name: '仙人掌小盆栽', nameEn: 'Cactus Pot', cat: 'plant', slot: 'floor', w: 1, d: 1,
    palette: ['#e0b48a', '#a8bfb0', '#d99a8a', '#c9c2b0'], tags: ['natural', 'modern'], budget: 35,
    blurb: '带小花的圆滚滚盆栽，放哪儿都可爱',
  },
  {
    id: 'flower-vase', name: '鲜花花瓶', nameEn: 'Flower Vase', cat: 'plant', slot: 'floor', w: 1, d: 1,
    palette: ['#f2e6d8', '#e8b4b8', '#a9c4c0', '#e8c97a'], tags: ['cozy', 'retro'], budget: 40,
    blurb: '陶瓷花瓶与一束时令鲜花',
  },
  // ---- 灯具 4（另 2 件壁灯 / 串灯在墙面区）----
  {
    id: 'floor-lamp', name: '钓鱼落地灯', nameEn: 'Arc Floor Lamp', cat: 'light', slot: 'floor', w: 1, d: 1,
    palette: ['#f2d49b', '#e8b98a', '#f3e2c0', '#d9a57a'], tags: ['cozy', 'retro'], budget: 90,
    light: { color: WARM, intensity: 0.95, height: 1.7 },
    blurb: '弧形灯杆垂下的暖光罩，夜晚氛围担当',
  },
  {
    id: 'table-lamp', name: '蘑菇台灯', nameEn: 'Mushroom Lamp', cat: 'light', slot: 'floor', w: 1, d: 1,
    palette: ['#f2d49b', '#e6a5a0', '#a9c7c2', '#f3e3c3'], tags: ['retro', 'cozy'], budget: 55,
    light: { color: WARM, intensity: 0.65, height: 0.5 },
    blurb: '圆蘑菇灯罩，复古又温柔',
  },
  {
    id: 'pendant-lamp', name: '纸艺吊灯', nameEn: 'Paper Pendant', cat: 'light', slot: 'floor', w: 1, d: 1,
    palette: ['#f5e7cd', '#e8c9a0', '#d9e0d2', '#f0d2b8'], tags: ['natural', 'modern'], budget: 80,
    light: { color: '#ffe0a8', intensity: 0.85, height: 2.05 },
    blurb: '从天花板垂下的纸艺灯笼，柔光满屋',
  },
  {
    id: 'candle-set', name: '香薰烛台', nameEn: 'Candle Set', cat: 'light', slot: 'floor', w: 1, d: 1,
    palette: ['#f2d49b', '#e8b4a0', '#d7c9b0', '#b9c7b0'], tags: ['cozy', 'retro'], budget: 30,
    light: { color: '#ffb766', intensity: 0.35, height: 0.22 },
    blurb: '三支高低蜡烛与黄铜托盘，摇曳微光',
  },
  // ---- 墙面 10 ----
  {
    id: 'painting-a', name: '壁画·麦田暖阳', nameEn: 'Wheat Field Painting', cat: 'wall', slot: 'wall', w: 1, d: 1, tier: 0,
    palette: ['#b98a5a', '#3f4a5a', '#596b58', '#c9b089'], tags: ['retro', 'cozy'], budget: 65,
    blurb: '金色麦田与暖阳的油画，木框装裱',
  },
  {
    id: 'painting-b', name: '壁画·海岸清晨', nameEn: 'Seaside Morning', cat: 'wall', slot: 'wall', w: 1, d: 1, tier: 0,
    palette: ['#b98a5a', '#3f4a5a', '#596b58', '#c9b089'], tags: ['natural', 'modern'], budget: 65,
    blurb: '晨雾海岸的清新油画，白橡画框',
  },
  {
    id: 'painting-c', name: '壁画·静物花束', nameEn: 'Floral Still Life', cat: 'wall', slot: 'wall', w: 1, d: 1, tier: 0,
    palette: ['#b98a5a', '#3f4a5a', '#596b58', '#c9b089'], tags: ['cozy', 'retro'], budget: 65,
    blurb: '陶罐花束静物油画，暖调复古',
  },
  {
    id: 'painting-d', name: '壁画·森林小径', nameEn: 'Forest Path', cat: 'wall', slot: 'wall', w: 1, d: 1, tier: 0,
    palette: ['#b98a5a', '#3f4a5a', '#596b58', '#c9b089'], tags: ['natural', 'retro'], budget: 65,
    blurb: '林间光影小径油画，绿意盎然',
  },
  {
    id: 'wall-shelf', name: '壁挂搁板', nameEn: 'Wall Shelf', cat: 'wall', slot: 'wall', w: 2, d: 1, tier: 1,
    palette: ['#c79a6b', '#8a9a8c', '#e3d2b4', '#5a6478'], tags: ['natural', 'cozy'], budget: 55,
    blurb: '双层壁挂搁板，摆着小书与多肉',
  },
  {
    id: 'wall-clock', name: '木框挂钟', nameEn: 'Wall Clock', cat: 'wall', slot: 'wall', w: 1, d: 1, tier: 1,
    palette: ['#b98a5a', '#3f4a5a', '#596b58', '#c9b089'], tags: ['retro', 'cozy'], budget: 45,
    blurb: '原木边框的圆挂钟，指针停在惬意时刻',
  },
  {
    id: 'mirror-round', name: '黄铜圆镜', nameEn: 'Brass Mirror', cat: 'wall', slot: 'wall', w: 1, d: 1, tier: 0,
    palette: ['#c9a227', '#8f8f9a', '#b8835a', '#5b6470'], tags: ['modern', 'retro'], budget: 60,
    blurb: '黄铜细框圆镜，让房间显得更大',
  },
  {
    id: 'string-lights', name: '暖光串灯', nameEn: 'String Lights', cat: 'light', slot: 'wall', w: 2, d: 1, tier: 1,
    palette: ['#ffd98a', '#ffc4a3', '#ffe9b8', '#ffd0d0'], tags: ['cozy', 'retro'], budget: 60,
    light: { color: '#ffd68a', intensity: 0.8, height: 2.35 },
    blurb: '沿墙垂挂的一串暖黄小灯',
  },
  {
    id: 'wall-sconce', name: '壁灯', nameEn: 'Wall Sconce', cat: 'light', slot: 'wall', w: 1, d: 1, tier: 0,
    palette: ['#f2d49b', '#e8b98a', '#f3e2c0', '#d9c7b0'], tags: ['modern', 'cozy'], budget: 50,
    light: { color: WARM, intensity: 0.55, height: 1.55 },
    blurb: '磨砂玻璃罩壁灯，柔和不刺眼',
  },
  {
    id: 'hanging-plant', name: '垂吊绿萝', nameEn: 'Hanging Pothos', cat: 'plant', slot: 'wall', w: 1, d: 1, tier: 1,
    palette: ['#d9cbb4', '#c98b6b', '#8fa8a0', '#e6d7bd'], tags: ['natural', 'cozy'], budget: 45,
    blurb: '麻绳吊起的绿萝，藤蔓自然垂落',
  },
];

export const ROOM_ITEM_IDS: readonly string[] = ROOM_ITEMS.map((d) => d.id);
export const ROOM_ITEM_MAP: Readonly<Record<string, ItemDef>> = Object.freeze(
  Object.fromEntries(ROOM_ITEMS.map((d) => [d.id, d])),
);
export const ROOM_ITEM_INDEX: Readonly<Record<string, number>> = Object.freeze(
  Object.fromEntries(ROOM_ITEMS.map((d, i) => [d.id, i])),
);

export function roomItem(id: string): ItemDef | null {
  return ROOM_ITEM_MAP[id] ?? null;
}

export function itemsByCategory(cat: ItemCategory | 'all'): readonly ItemDef[] {
  return cat === 'all' ? ROOM_ITEMS : ROOM_ITEMS.filter((d) => d.cat === cat);
}

export function itemsByTag(tag: StyleTag): readonly ItemDef[] {
  return ROOM_ITEMS.filter((d) => d.tags.includes(tag));
}

/** 画框类物品 → ComfyUI 油画贴图文件名（app 端映射材质 Art） */
export const PAINTING_TEXTURE: Readonly<Record<string, string>> = Object.freeze({
  'painting-a': 'tex-roomdecor-art-a.jpg',
  'painting-b': 'tex-roomdecor-art-b.jpg',
  'painting-c': 'tex-roomdecor-art-c.jpg',
  'painting-d': 'tex-roomdecor-art-d.jpg',
});

export const ROOM_STATS = Object.freeze({
  itemCount: ROOM_ITEMS.length,
  floorCount: ROOM_ITEMS.filter((d) => d.slot === 'floor').length,
  rugCount: ROOM_ITEMS.filter((d) => d.slot === 'rug').length,
  wallCount: ROOM_ITEMS.filter((d) => d.slot === 'wall').length,
  lightCount: ROOM_ITEMS.filter((d) => d.light).length,
});