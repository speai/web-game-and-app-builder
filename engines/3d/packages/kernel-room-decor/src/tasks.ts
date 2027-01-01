// kernel-room-decor 主题任务：8 个手工主题（自由装修之外的「主题任务」与「每日挑战」共用模板），
// 每日挑战按日期键 FNV-1a 哈希确定性抽取模板，同一日期所有设备得到同一任务。

import { CATEGORY_LABELS, STYLE_LABELS, WALLPAPERS, FLOORINGS, type RoomGoal, type RoomTask, type StyleTag } from './types.js';
import { roomItem } from './catalog.js';

interface TaskSeed {
  id: string;
  title: string;
  titleEn: string;
  desc: string;
  descEn: string;
  style: StyleTag;
  wallpaper: number;
  flooring: number;
  time: 'day' | 'night';
  budget: number;
  par: number;
  goals: readonly RoomGoal[];
}

const SEEDS: readonly TaskSeed[] = [
  {
    id: 'cream-morning', title: '奶油晨光', titleEn: 'Cream Morning',
    desc: '用一张云朵沙发、一块圆毯和几株绿植，把奶油色小屋布置成晒着晨光的客厅。',
    descEn: 'A cloud sofa, a round rug and a few plants for a sunlit cream living room.',
    style: 'cozy', wallpaper: 0, flooring: 0, time: 'day', budget: 780, par: 820,
    goals: [
      { kind: 'item', key: 'sofa-cozy', count: 1 },
      { kind: 'item', key: 'coffee-table', count: 1 },
      { kind: 'category', key: 'rug', count: 1 },
      { kind: 'category', key: 'plant', count: 1 },
      { kind: 'category', key: 'light', count: 1 },
      { kind: 'total', key: '', count: 8 },
    ],
  },
  {
    id: 'botanical-corner', title: '绿意角落', titleEn: 'Botanical Corner',
    desc: '鼠尾草壁纸配满屋绿植，给爱看书的你留一个被植物包围的阅读角。',
    descEn: 'Sage wallpaper, plenty of greenery and a reading chair in a botanical corner.',
    style: 'natural', wallpaper: 1, flooring: 0, time: 'day', budget: 900, par: 830,
    goals: [
      { kind: 'category', key: 'plant', count: 3 },
      { kind: 'item', key: 'armchair', count: 1 },
      { kind: 'item', key: 'bookshelf', count: 1 },
      { kind: 'category', key: 'rug', count: 1 },
      { kind: 'wall', key: '', count: 1 },
      { kind: 'category', key: 'light', count: 1 },
      { kind: 'total', key: '', count: 10 },
    ],
  },
  {
    id: 'dusk-reading', title: '暮色书房', titleEn: 'Dusk Study',
    desc: '暮色蓝墙、深胡桃木地板与一盏落地灯，布置入夜后的复古书房。',
    descEn: 'Dusk-blue walls, walnut floor and a warm floor lamp for a retro study at night.',
    style: 'retro', wallpaper: 2, flooring: 2, time: 'night', budget: 950, par: 860,
    goals: [
      { kind: 'item', key: 'desk-study', count: 1 },
      { kind: 'item', key: 'dining-chair', count: 1 },
      { kind: 'item', key: 'bookshelf', count: 1 },
      { kind: 'item', key: 'floor-lamp', count: 1 },
      { kind: 'wall', key: '', count: 2 },
      { kind: 'category', key: 'rug', count: 1 },
      { kind: 'total', key: '', count: 9 },
    ],
  },
  {
    id: 'tea-time', title: '午后茶叙', titleEn: 'Tea Time',
    desc: '原木餐桌配两把曲木餐椅，摆上鲜花与烛台，等朋友来喝下午茶。',
    descEn: 'A wooden dining table, two bistro chairs, fresh flowers and candles for tea.',
    style: 'cozy', wallpaper: 0, flooring: 0, time: 'day', budget: 760, par: 800,
    goals: [
      { kind: 'item', key: 'dining-table', count: 1 },
      { kind: 'item', key: 'dining-chair', count: 2 },
      { kind: 'item', key: 'side-table', count: 1 },
      { kind: 'category', key: 'plant', count: 1 },
      { kind: 'wall', key: '', count: 1 },
      { kind: 'category', key: 'light', count: 1 },
      { kind: 'total', key: '', count: 9 },
    ],
  },
  {
    id: 'boho-lounge', title: '波西米亚客厅', titleEn: 'Boho Lounge',
    desc: '几何长毯、豆袋、串灯与大叶植物，做一间慵懒的复古波西米亚客厅。',
    descEn: 'A woven rug, beanbag, string lights and big leafy plants for a boho lounge.',
    style: 'retro', wallpaper: 0, flooring: 0, time: 'night', budget: 850, par: 880,
    goals: [
      { kind: 'item', key: 'beanbag', count: 1 },
      { kind: 'item', key: 'rug-rect', count: 1 },
      { kind: 'item', key: 'monstera', count: 1 },
      { kind: 'item', key: 'floor-lamp', count: 1 },
      { kind: 'item', key: 'string-lights', count: 1 },
      { kind: 'wall', key: '', count: 2 },
      { kind: 'category', key: 'plant', count: 2 },
      { kind: 'total', key: '', count: 9 },
    ],
  },
  {
    id: 'minimal-studio', title: '极简公寓', titleEn: 'Minimal Studio',
    desc: '奶油水磨石配双人床、书桌与黄铜圆镜，布置一间克制又舒服的单身公寓。',
    descEn: 'Terrazzo floor, a cozy bed, a study desk and a brass mirror for a minimal studio.',
    style: 'modern', wallpaper: 0, flooring: 1, time: 'day', budget: 1000, par: 820,
    goals: [
      { kind: 'item', key: 'bed-cozy', count: 1 },
      { kind: 'item', key: 'desk-study', count: 1 },
      { kind: 'item', key: 'stool', count: 1 },
      { kind: 'item', key: 'floor-lamp', count: 1 },
      { kind: 'item', key: 'mirror-round', count: 1 },
      { kind: 'category', key: 'plant', count: 1 },
      { kind: 'category', key: 'rug', count: 1 },
      { kind: 'total', key: '', count: 8 },
    ],
  },
  {
    id: 'cozy-night', title: '暖灯夜话', titleEn: 'Cozy Night',
    desc: '入夜了，点亮吊灯和落地灯，沙发、扶手椅围着圆毯，挂上两幅油画慢慢聊。',
    descEn: 'Light the pendant and floor lamp, gather the sofa and armchair around a round rug.',
    style: 'cozy', wallpaper: 0, flooring: 0, time: 'night', budget: 1150, par: 890,
    goals: [
      { kind: 'item', key: 'sofa-cozy', count: 1 },
      { kind: 'item', key: 'armchair', count: 1 },
      { kind: 'category', key: 'rug', count: 1 },
      { kind: 'item', key: 'pendant-lamp', count: 1 },
      { kind: 'item', key: 'floor-lamp', count: 1 },
      { kind: 'wall', key: '', count: 2 },
      { kind: 'category', key: 'plant', count: 1 },
      { kind: 'total', key: '', count: 10 },
    ],
  },
  {
    id: 'window-nook', title: '窗边小憩', titleEn: 'Window Nook',
    desc: '窗边长凳、小边几和垂吊绿萝，打造午后最想赖着的窗边小角落。',
    descEn: 'A window bench, side table and hanging pothos for a lazy afternoon nook.',
    style: 'natural', wallpaper: 1, flooring: 0, time: 'day', budget: 800, par: 820,
    goals: [
      { kind: 'item', key: 'bench-window', count: 1 },
      { kind: 'item', key: 'side-table', count: 1 },
      { kind: 'category', key: 'plant', count: 2 },
      { kind: 'item', key: 'hanging-plant', count: 1 },
      { kind: 'category', key: 'rug', count: 1 },
      { kind: 'category', key: 'light', count: 1 },
      { kind: 'wall', key: '', count: 1 },
      { kind: 'total', key: '', count: 9 },
    ],
  },
];

export const ROOM_TASKS: readonly RoomTask[] = SEEDS.map((s, index) => ({ ...s, index, daily: true }));

export const ROOM_TASK_IDS: readonly string[] = ROOM_TASKS.map((t) => t.id);

export function roomTask(id: string): RoomTask | null {
  return ROOM_TASKS.find((t) => t.id === id) ?? null;
}

/** FNV-1a 32-bit 字符串哈希（确定性、跨平台一致）。 */
export function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** 把 Date 的本地年月日转成 YYYY-MM-DD 键（内核不读系统时钟，日期由调用方传入）。 */
export function dailyKeyFor(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 公历闰年 / 每月天数（纯算术，内核不构造 Date 实例）。 */
function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

function daysInMonth(y: number, m: number): number {
  if (m === 2) return isLeapYear(y) ? 29 : 28;
  return m === 4 || m === 6 || m === 9 || m === 11 ? 30 : 31;
}

/** 公历日期 ↔ 1970-01-01 起的天数（Howard Hinnant civil calendar 算法，跨平台无时区歧义）。 */
function daysFromCivil(y: number, m: number, d: number): number {
  const yy = y - (m <= 2 ? 1 : 0);
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

function civilFromDays(z: number): [number, number, number] {
  const zz = z + 719468;
  const era = Math.floor(zz / 146097);
  const doe = zz - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  const y = yoe + era * 400 + (m <= 2 ? 1 : 0);
  return [y, m, d];
}

const EPOCH_2024 = daysFromCivil(2024, 1, 1);

export function isValidDayKey(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  if (y < 2024 || y > 2100 || m < 1 || m > 12 || d < 1) return false;
  return d <= daysInMonth(y, m);
}

/** YYYY-MM-DD → 自 2024-01-01 起的天数（0..65535，供分享码 uint16 编码）。 */
export function dayNumber(key: string): number {
  if (!isValidDayKey(key)) return 0;
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  const days = daysFromCivil(y, m, d) - EPOCH_2024;
  return Math.max(0, Math.min(65535, days));
}

export function dayKeyFromNumber(n: number): string {
  const [y, m, d] = civilFromDays(EPOCH_2024 + Math.max(0, Math.min(65535, Math.round(n))));
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** 每日挑战：按日期键哈希抽取 8 个主题模板之一，返回 `daily-<dayKey>` 任务。 */
export function dailyTaskFor(dayKey: string): RoomTask {
  const key = isValidDayKey(dayKey) ? dayKey : '2026-01-01';
  const seed = ROOM_TASKS[fnv1a(`roomdecor:${key}`) % ROOM_TASKS.length]!;
  return {
    ...seed,
    id: `daily-${key}`,
    title: `今日·${seed.title}`,
    titleEn: `Daily · ${seed.titleEn}`,
    desc: `今日主题：${seed.desc}`,
    descEn: `Today's theme: ${seed.descEn}`,
    daily: true,
  };
}

export function goalLabel(goal: RoomGoal, lang: 'zh' | 'en' = 'zh'): string {
  const n = goal.count;
  if (lang === 'en') {
    switch (goal.kind) {
      case 'item': {
        const d = roomItem(goal.key);
        return `${d ? d.nameEn : goal.key} ×${n}`;
      }
      case 'category': {
        const c = CATEGORY_LABELS[goal.key as keyof typeof CATEGORY_LABELS];
        return `${c ? c.en : goal.key} ×${n}`;
      }
      case 'tag': {
        const t = STYLE_LABELS[goal.key as keyof typeof STYLE_LABELS];
        return `${t ? t.en : goal.key} style ×${n}`;
      }
      case 'wallpaper': return `Wallpaper: ${WALLPAPERS[Number(goal.key)]?.nameEn ?? goal.key}`;
      case 'flooring': return `Floor: ${FLOORINGS[Number(goal.key)]?.nameEn ?? goal.key}`;
      case 'time': return goal.key === 'night' ? 'Night lighting' : 'Daylight';
      case 'light': return `Any light ×${n}`;
      case 'total': return `Total items ×${n}`;
      case 'wall': return `Wall decor ×${n}`;
      case 'plant': return `Plants ×${n}`;
      case 'rug': return `Rugs ×${n}`;
      default: return goal.key;
    }
  }
  switch (goal.kind) {
    case 'item': {
      const d = roomItem(goal.key);
      return `${d ? d.name : goal.key} ×${n}`;
    }
    case 'category': {
      const c = CATEGORY_LABELS[goal.key as keyof typeof CATEGORY_LABELS];
      return `${c ? c.zh : goal.key} ×${n}`;
    }
    case 'tag': {
      const t = STYLE_LABELS[goal.key as keyof typeof STYLE_LABELS];
      return `${t ? t.zh : goal.key}风格 ×${n}`;
    }
    case 'wallpaper': return `壁纸换成「${WALLPAPERS[Number(goal.key)]?.name ?? goal.key}」`;
    case 'flooring': return `地板换成「${FLOORINGS[Number(goal.key)]?.name ?? goal.key}」`;
    case 'time': return goal.key === 'night' ? '切换到夜晚灯光' : '切换到白天光线';
    case 'light': return `任意灯具 ×${n}`;
    case 'total': return `房间物品 ≥ ${n} 件`;
    case 'wall': return `墙面装饰 ×${n}`;
    case 'plant': return `绿植 ×${n}`;
    case 'rug': return `地毯 ×${n}`;
    default: return goal.key;
  }
}