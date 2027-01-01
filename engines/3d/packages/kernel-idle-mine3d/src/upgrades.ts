// 四项升级：矿镐（点击）/ 矿工（自动）/ 矿车（全局倍率）/ 矿灯（暴击率）。
// 全部纯函数：价格、升级效果、可购判断。

export type UpgradeId = 'pick' | 'miner' | 'cart' | 'lamp';

export const UPGRADE_IDS: readonly UpgradeId[] = ['pick', 'miner', 'cart', 'lamp'];

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  nameEn: string;
  icon: string;
  baseCost: number;
  growth: number;
  /** 每级效果说明（zh / en）。 */
  effect: string;
  effectEn: string;
}

export const UPGRADES: Record<UpgradeId, UpgradeDef> = {
  pick: {
    id: 'pick',
    name: '精钢矿镐',
    nameEn: 'Steel Pick',
    icon: 'pick',
    baseCost: 15,
    growth: 1.3,
    effect: '点击威力 ×1.16 / 级',
    effectEn: 'Tap power ×1.16 per level',
  },
  miner: {
    id: 'miner',
    name: '矿工',
    nameEn: 'Miner',
    icon: 'miner',
    baseCost: 30,
    growth: 1.21,
    effect: '每秒自动开采 +5 矿石 / 级（随层数放大）',
    effectEn: '+5 ore/sec per level (scales with depth)',
  },
  cart: {
    id: 'cart',
    name: '矿车',
    nameEn: 'Mine Cart',
    icon: 'cart',
    baseCost: 90,
    growth: 1.58,
    effect: '全部产出 +25% / 级',
    effectEn: '+25% all ore output per level',
  },
  lamp: {
    id: 'lamp',
    name: '矿灯',
    nameEn: 'Lantern',
    icon: 'lamp',
    baseCost: 140,
    growth: 1.62,
    effect: '暴击率 +2% / 级（暴击 ×3 矿石）',
    effectEn: '+2% crit chance per level (crit ×3 ore)',
  },
};

export type UpgradeLevels = Record<UpgradeId, number>;

export function emptyUpgrades(): UpgradeLevels {
  return { pick: 0, miner: 0, cart: 0, lamp: 0 };
}

export function cloneUpgrades(u: UpgradeLevels): UpgradeLevels {
  return { pick: u.pick, miner: u.miner, cart: u.cart, lamp: u.lamp };
}

/** 升级到下一级的价格（整数，向上取整）。 */
export function upgradeCost(id: UpgradeId, level: number): number {
  const def = UPGRADES[id];
  const lv = Math.max(0, Math.floor(level));
  return Math.ceil(def.baseCost * Math.pow(def.growth, lv));
}

/** 当前总花费（调试 / 结算展示）。 */
export function totalSpent(levels: UpgradeLevels): number {
  let sum = 0;
  for (const id of UPGRADE_IDS) {
    for (let l = 0; l < levels[id]; l++) sum += upgradeCost(id, l);
  }
  return sum;
}
