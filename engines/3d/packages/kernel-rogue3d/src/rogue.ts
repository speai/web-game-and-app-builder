// rogue3d 内核：7×7 回合制房间（可走 1..5 内室）/ 3 主题 / 3 模式 / 自动攻击 / 3 主动技能 / 12 祝福 + 14 Build 组合 / 10 层 Boss / 每日种子 / 结算星级 / 确定性自动通关。
// 状态为可变对象（与 kernel-hidden3d / kernel-idle-mine3d 同风格）：调用方持有 state，通过 moveHero / waitTurn / castSkill / chooseBlessing / descend 推进。
// 零时钟、零 Math.random、零 Date：所有随机由 seed 派生（mulberry32 / FNV-1a）。

export const ROGUE_THEMES = ['dungeon', 'ice', 'library'] as const;
export type ThemeId = (typeof ROGUE_THEMES)[number];

export const ROGUE_MODES = ['adventure', 'daily', 'endless'] as const;
export type RogueMode = (typeof ROGUE_MODES)[number];

export const GRID = 7;
export const ROOM_MIN = 1;
export const ROOM_MAX = 5;
export const HERO_SPAWN = { x: 1, z: 5 } as const;
export const PORTAL_POS = { x: 3, z: 3 } as const;
export const FINAL_FLOOR = 10;
export const BASE_HP = 150;
export const BASE_ATK = 18;
export const BASE_DEF = 3;
export const BASE_CRIT = 0.1;
export const CRIT_MULT = 1.8;

export interface ThemeDef {
  id: ThemeId;
  name: string;
  nameEn: string;
  tagline: string;
  taglineEn: string;
}

export const THEME_DEFS: Record<ThemeId, ThemeDef> = {
  dungeon: { id: 'dungeon', name: '沉眠地牢', nameEn: 'Sunken Dungeon', tagline: '火把与苔石之间，方块魔物蠢蠢欲动', taglineEn: 'Torchlit flagstones where cube monsters stir' },
  ice: { id: 'ice', name: '霜晶冰窖', nameEn: 'Frost Cellar', tagline: '幽蓝冰晶封存的旧酒窖，霜灵在冷雾里游荡', taglineEn: 'A frozen cellar of blue crystals and drifting wraiths' },
  library: { id: 'library', name: '秘典图书馆', nameEn: 'Arcane Library', tagline: '高耸书架与悬浮烛火，被遗忘的咒文正在苏醒', taglineEn: 'Lofty shelves and floating candles wake forgotten runes' },
};

export interface ModeDef {
  id: RogueMode;
  name: string;
  nameEn: string;
  floors: number;
  scoreMult: number;
  desc: string;
  descEn: string;
}

export const MODE_DEFS: Record<RogueMode, ModeDef> = {
  adventure: { id: 'adventure', name: '冒险模式', nameEn: 'Adventure', floors: FINAL_FLOOR, scoreMult: 1, desc: '十层试炼，每两层三选一祝福，击败第十层魔王', descEn: 'Ten floors, a blessing every two floors, defeat the 10F overlord' },
  daily: { id: 'daily', name: '每日挑战', nameEn: 'Daily Run', floors: FINAL_FLOOR, scoreMult: 1.2, desc: '每日固定种子与主题，同一起点公平冲分 ×1.2', descEn: 'Fixed daily seed and theme; fair score attack ×1.2' },
  endless: { id: 'endless', name: '无尽模式', nameEn: 'Endless', floors: 0, scoreMult: 1, desc: '没有终点，层数越深怪物越强，直到倒下', descEn: 'No finish line; deeper floors hit harder until you fall' },
};

export const STAR_THRESHOLDS: Record<RogueMode, readonly [number, number, number]> = {
  adventure: [3800, 5800, 7800],
  daily: [5000, 7200, 9200],
  endless: [5000, 12000, 25000],
};

export function starsForScore(mode: RogueMode, score: number): number {
  const th = STAR_THRESHOLDS[mode];
  if (score >= th[2]) return 3;
  if (score >= th[1]) return 2;
  if (score >= th[0]) return 1;
  return 0;
}

// ---------------------------------------------------------------------------- 确定性哈希 / 洗牌 / RNG

export function fnv1a(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: readonly T[], seed: number): T[] {
  const out = arr.slice();
  let s = (seed >>> 0) || 1;
  for (let i = out.length - 1; i > 0; i -= 1) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const j = s % (i + 1);
    const a = out[i] as T;
    const b = out[j] as T;
    out[i] = b;
    out[j] = a;
  }
  return out;
}

// ---------------------------------------------------------------------------- 敌人定义

export const ENEMY_TYPES = ['slime', 'bat', 'skeleton', 'imp', 'golem', 'wraith', 'mage', 'boss-cube'] as const;
export type EnemyType = (typeof ENEMY_TYPES)[number];

export interface EnemyDef {
  id: EnemyType;
  name: string;
  nameEn: string;
  hp: number;
  atk: number;
  speed: number;
  actEvery: number;
  ranged: boolean;
  boss: boolean;
  score: number;
  gold: number;
}

export const ENEMY_DEFS: Record<EnemyType, EnemyDef> = {
  slime: { id: 'slime', name: '凝胶史莱姆', nameEn: 'Gel Slime', hp: 24, atk: 4, speed: 1, actEvery: 1, ranged: false, boss: false, score: 40, gold: 4 },
  bat: { id: 'bat', name: '洞穴魔蝠', nameEn: 'Cave Bat', hp: 18, atk: 5, speed: 2, actEvery: 1, ranged: false, boss: false, score: 45, gold: 4 },
  skeleton: { id: 'skeleton', name: '骷髅卫士', nameEn: 'Bone Guard', hp: 30, atk: 6, speed: 1, actEvery: 1, ranged: false, boss: false, score: 55, gold: 6 },
  imp: { id: 'imp', name: '顽劣小恶魔', nameEn: 'Mischief Imp', hp: 22, atk: 5, speed: 1, actEvery: 1, ranged: false, boss: false, score: 50, gold: 5 },
  golem: { id: 'golem', name: '符文石像', nameEn: 'Rune Golem', hp: 60, atk: 8, speed: 1, actEvery: 2, ranged: false, boss: false, score: 85, gold: 10 },
  wraith: { id: 'wraith', name: '霜雾幽魂', nameEn: 'Frost Wraith', hp: 26, atk: 9, speed: 1, actEvery: 1, ranged: true, boss: false, score: 70, gold: 8 },
  mage: { id: 'mage', name: '禁书术士', nameEn: 'Tome Mage', hp: 24, atk: 10, speed: 1, actEvery: 1, ranged: true, boss: false, score: 75, gold: 9 },
  'boss-cube': { id: 'boss-cube', name: '魔方领主', nameEn: 'Overlord Cube', hp: 130, atk: 9, speed: 1, actEvery: 1, ranged: false, boss: true, score: 260, gold: 28 },
};

export const THEME_ENEMIES: Record<ThemeId, readonly EnemyType[]> = {
  dungeon: ['slime', 'bat', 'skeleton', 'golem'],
  ice: ['slime', 'bat', 'wraith', 'golem'],
  library: ['imp', 'mage', 'skeleton', 'wraith'],
};

// ---------------------------------------------------------------------------- 技能定义

export const SKILL_IDS = ['nova', 'whirl', 'guard'] as const;
export type SkillId = (typeof SKILL_IDS)[number];

export interface SkillDef {
  id: SkillId;
  name: string;
  nameEn: string;
  cd: number;
  desc: string;
  descEn: string;
}

export const SKILL_DEFS: Record<SkillId, SkillDef> = {
  nova: { id: 'nova', name: '星爆冲击', nameEn: 'Star Nova', cd: 4, desc: '半径 2 格内全部敌人受 1.6× 攻击伤害', descEn: '1.6× ATK to all enemies within radius 2' },
  whirl: { id: 'whirl', name: '回旋斩', nameEn: 'Whirl Cut', cd: 3, desc: '周围 1 格敌人受 2.0× 攻击伤害', descEn: '2.0× ATK to adjacent enemies' },
  guard: { id: 'guard', name: '圣盾术', nameEn: 'Aegis', cd: 5, desc: '获得 18 护盾并回复 10 生命', descEn: 'Gain 18 shield and heal 10 HP' },
};

// ---------------------------------------------------------------------------- 祝福 / Build 组合

export interface BlessingDef {
  id: string;
  name: string;
  nameEn: string;
  desc: string;
  descEn: string;
  icon: string;
}

export const BLESSING_DEFS: readonly BlessingDef[] = [
  { id: 'flame-blade', name: '烈焰剑刃', nameEn: 'Flame Blade', desc: '攻击 +6', descEn: '+6 ATK', icon: 'sword' },
  { id: 'vamp-fang', name: '吸血獠牙', nameEn: 'Vamp Fang', desc: '每次击杀回复 2 生命', descEn: 'Heal 2 HP on each kill', icon: 'fang' },
  { id: 'thorn-mail', name: '荆棘护甲', nameEn: 'Thorn Mail', desc: '防御 +3', descEn: '+3 DEF', icon: 'shield' },
  { id: 'hawk-eye', name: '鹰眼符文', nameEn: 'Hawk Rune', desc: '暴击率 +15%', descEn: '+15% crit chance', icon: 'eye' },
  { id: 'star-whirl', name: '回旋星刃', nameEn: 'Star Whirl', desc: '普通攻击同时命中所有相邻敌人', descEn: 'Basic attacks hit every adjacent enemy', icon: 'whirl' },
  { id: 'frost-nova', name: '霜冻新星', nameEn: 'Frost Nova', desc: '星爆冲击半径 +1、伤害 +40%', descEn: 'Star Nova radius +1 and damage +40%', icon: 'snow' },
  { id: 'wind-boots', name: '疾风靴', nameEn: 'Wind Boots', desc: '所有技能冷却 -1 回合', descEn: 'All skill cooldowns -1 turn', icon: 'boot' },
  { id: 'holy-wall', name: '圣光壁垒', nameEn: 'Holy Wall', desc: '每层开局获得 12 护盾', descEn: '+12 shield at the start of every floor', icon: 'aegis' },
  { id: 'midas-touch', name: '点金术', nameEn: 'Midas Touch', desc: '得分与金币 +25%', descEn: '+25% score and gold', icon: 'coin' },
  { id: 'grimoire', name: '魔导书', nameEn: 'Grimoire', desc: '技能伤害 +40%', descEn: '+40% skill damage', icon: 'book' },
  { id: 'life-spring', name: '生命之泉', nameEn: 'Life Spring', desc: '生命上限 +25，每回合回复 3', descEn: '+25 max HP and heal 3 per turn', icon: 'heart' },
  { id: 'long-spear', name: '长柄战戟', nameEn: 'Long Spear', desc: '普通攻击距离 +1 格', descEn: 'Basic attack range +1 tile', icon: 'spear' },
];

const BLESSING_BY_ID = new Map<string, BlessingDef>(BLESSING_DEFS.map((b) => [b.id, b]));

export function blessingDef(id: string): BlessingDef | undefined {
  return BLESSING_BY_ID.get(id);
}

export interface BuildDef {
  id: string;
  name: string;
  nameEn: string;
  requires: readonly string[];
  atk?: number;
  def?: number;
  crit?: number;
  hp?: number;
  skillBonus?: number;
  scoreBonus?: number;
  desc: string;
  descEn: string;
}

/** 14 种 Build 组合（≥12 要求）：由已获得的祝福自动激活，额外给属性加成。 */
export const BUILD_DEFS: readonly BuildDef[] = [
  { id: 'berserker', name: '烈焰狂战', nameEn: 'Flame Berserker', requires: ['flame-blade', 'hawk-eye'], atk: 4, crit: 0.05, desc: '攻击 +4、暴击 +5%', descEn: '+4 ATK, +5% crit' },
  { id: 'bloodlord', name: '血月领主', nameEn: 'Blood Moon Lord', requires: ['vamp-fang', 'life-spring'], atk: 2, hp: 12, desc: '攻击 +2、生命 +12', descEn: '+2 ATK, +12 HP' },
  { id: 'warden', name: '圣盾守卫', nameEn: 'Aegis Warden', requires: ['thorn-mail', 'holy-wall'], def: 3, hp: 15, desc: '防御 +3、生命 +15', descEn: '+3 DEF, +15 HP' },
  { id: 'stormcaller', name: '星界风暴', nameEn: 'Star Storm', requires: ['frost-nova', 'grimoire'], skillBonus: 0.15, desc: '技能伤害 +15%', descEn: '+15% skill damage' },
  { id: 'bladedancer', name: '星刃舞者', nameEn: 'Star Dancer', requires: ['star-whirl', 'hawk-eye'], atk: 3, crit: 0.05, desc: '攻击 +3、暴击 +5%', descEn: '+3 ATK, +5% crit' },
  { id: 'skirmisher', name: '疾风游侠', nameEn: 'Gale Ranger', requires: ['wind-boots', 'long-spear'], atk: 3, crit: 0.03, desc: '攻击 +3、暴击 +3%', descEn: '+3 ATK, +3% crit' },
  { id: 'alchemist', name: '黄金炼金', nameEn: 'Gilded Alchemist', requires: ['midas-touch', 'life-spring'], scoreBonus: 0.2, hp: 10, desc: '得分 +20%、生命 +10', descEn: '+20% score, +10 HP' },
  { id: 'sage', name: '奥术学者', nameEn: 'Arcane Sage', requires: ['grimoire', 'hawk-eye'], skillBonus: 0.1, crit: 0.05, desc: '技能 +10%、暴击 +5%', descEn: '+10% skill, +5% crit' },
  { id: 'paladin', name: '圣殿骑士', nameEn: 'Temple Paladin', requires: ['thorn-mail', 'flame-blade'], atk: 3, def: 2, desc: '攻击 +3、防御 +2', descEn: '+3 ATK, +2 DEF' },
  { id: 'reaper', name: '收割者', nameEn: 'Soul Reaper', requires: ['vamp-fang', 'star-whirl'], atk: 3, desc: '攻击 +3', descEn: '+3 ATK' },
  { id: 'frostguard', name: '霜卫', nameEn: 'Frost Sentinel', requires: ['frost-nova', 'holy-wall'], def: 2, skillBonus: 0.1, desc: '防御 +2、技能 +10%', descEn: '+2 DEF, +10% skill' },
  { id: 'merchant', name: '寻宝猎人', nameEn: 'Relic Hunter', requires: ['midas-touch', 'wind-boots'], scoreBonus: 0.15, desc: '得分 +15%', descEn: '+15% score' },
  { id: 'titan', name: '泰坦壁垒', nameEn: 'Titan Bulwark', requires: ['flame-blade', 'thorn-mail', 'life-spring'], atk: 5, hp: 25, desc: '攻击 +5、生命 +25', descEn: '+5 ATK, +25 HP' },
  { id: 'archmage', name: '大法师', nameEn: 'Archmage', requires: ['frost-nova', 'grimoire', 'hawk-eye'], skillBonus: 0.2, crit: 0.05, desc: '技能 +20%、暴击 +5%', descEn: '+20% skill, +5% crit' },
];

export function activeBuilds(blessings: readonly string[]): BuildDef[] {
  const owned = new Set(blessings);
  return BUILD_DEFS.filter((b) => b.requires.every((r) => owned.has(r)));
}

// ---------------------------------------------------------------------------- 状态与数值

export interface HeroStats {
  atk: number;
  def: number;
  crit: number;
  range: number;
  skillBonus: number;
  scoreBonus: number;
  aoeAttack: boolean;
  cooldownReduce: number;
  maxHp: number;
  regen: number;
  lifesteal: number;
  novaRadius: number;
  novaMult: number;
  whirlMult: number;
  guardShield: number;
  guardHeal: number;
  goldBonus: number;
}

export function heroStats(state: Pick<RogueState, 'blessings'>): HeroStats {
  const owned = new Set(state.blessings);
  const builds = activeBuilds(state.blessings);
  const sum = (k: keyof Pick<BuildDef, 'atk' | 'def' | 'crit' | 'hp' | 'skillBonus' | 'scoreBonus'>): number =>
    builds.reduce((n, b) => n + (b[k] ?? 0), 0);
  return {
    atk: BASE_ATK + (owned.has('flame-blade') ? 6 : 0) + sum('atk'),
    def: BASE_DEF + (owned.has('thorn-mail') ? 3 : 0) + sum('def'),
    crit: BASE_CRIT + (owned.has('hawk-eye') ? 0.15 : 0) + sum('crit'),
    range: 1 + (owned.has('long-spear') ? 1 : 0),
    skillBonus: (owned.has('grimoire') ? 0.4 : 0) + sum('skillBonus'),
    scoreBonus: (owned.has('midas-touch') ? 0.25 : 0) + sum('scoreBonus'),
    aoeAttack: owned.has('star-whirl'),
    cooldownReduce: owned.has('wind-boots') ? 1 : 0,
    maxHp: BASE_HP + (owned.has('life-spring') ? 25 : 0) + sum('hp'),
    regen: owned.has('life-spring') ? 3 : 0,
    lifesteal: owned.has('vamp-fang') ? 2 : 0,
    novaRadius: 2 + (owned.has('frost-nova') ? 1 : 0),
    novaMult: 1.6 + (owned.has('frost-nova') ? 0.4 : 0),
    whirlMult: 2.0,
    guardShield: 18,
    guardHeal: 10,
    goldBonus: (owned.has('midas-touch') ? 0.25 : 0) + sum('scoreBonus'),
  };
}

export interface Pos {
  x: number;
  z: number;
}

export interface HeroState {
  x: number;
  z: number;
  hp: number;
  shield: number;
  gold: number;
  facingX: number;
  facingZ: number;
}

export interface EnemyState {
  uid: number;
  type: EnemyType;
  name: string;
  nameEn: string;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  atk: number;
  speed: number;
  actEvery: number;
  ranged: boolean;
  boss: boolean;
  score: number;
  gold: number;
}

export type RoguePhase = 'battle' | 'blessing' | 'cleared' | 'victory' | 'defeat';
export type RogueEndReason = 'victory' | 'defeat' | 'quit';

export interface RogueResult {
  mode: RogueMode;
  theme: ThemeId;
  dateKey: string | null;
  score: number;
  stars: number;
  floor: number;
  floorsCleared: number;
  kills: number;
  gold: number;
  turns: number;
  hp: number;
  maxHp: number;
  blessings: string[];
  builds: string[];
  won: boolean;
  reason: RogueEndReason;
}

export interface RogueEvent {
  type:
    | 'floor'
    | 'hero-move'
    | 'enemy-move'
    | 'hero-hit'
    | 'enemy-hit'
    | 'kill'
    | 'heal'
    | 'shield'
    | 'skill'
    | 'floor-clear'
    | 'blessing'
    | 'blessing-picked'
    | 'portal'
    | 'victory'
    | 'defeat';
  x?: number;
  z?: number;
  tx?: number;
  tz?: number;
  amount?: number;
  crit?: boolean;
  skill?: SkillId;
  enemy?: number;
  enemyType?: EnemyType;
  id?: string;
  floor?: number;
  theme?: ThemeId;
}

export interface RogueState {
  mode: RogueMode;
  theme: ThemeId;
  startTheme: ThemeId;
  dateKey: string | null;
  seed: number;
  floor: number;
  phase: RoguePhase;
  finished: boolean;
  scoreMult: number;
  grid: number[];
  hero: HeroState;
  enemies: EnemyState[];
  portal: Pos;
  blessings: string[];
  blessingChoices: string[];
  turn: number;
  turns: number;
  nextUid: number;
  cooldowns: Record<SkillId, number>;
  score: number;
  gold: number;
  kills: number;
  floorsCleared: number;
  floorAwarded: boolean;
  lastEvents: RogueEvent[];
  result: RogueResult | null;
}

export interface CreateRogueOptions {
  seed?: number;
  dateKey?: string;
}

export interface DailyInfo {
  dateKey: string;
  seed: number;
  theme: ThemeId;
  floors: number;
  scoreMult: number;
}

export function dailySeed(dateKey: string): number {
  return fnv1a(`rogue3d-daily:${dateKey}`);
}

export function dailyInfo(dateKey: string): DailyInfo {
  const seed = dailySeed(dateKey);
  const theme = ROGUE_THEMES[seed % ROGUE_THEMES.length] as ThemeId;
  return { dateKey, seed, theme, floors: FINAL_FLOOR, scoreMult: MODE_DEFS.daily.scoreMult };
}

export function themeForFloor(startTheme: ThemeId, floor: number): ThemeId {
  const base = ROGUE_THEMES.indexOf(startTheme);
  return ROGUE_THEMES[(base + Math.floor(Math.max(0, floor - 1) / 3)) % ROGUE_THEMES.length] as ThemeId;
}

// ---------------------------------------------------------------------------- 网格 / 寻路

export function idxOf(x: number, z: number): number {
  return z * GRID + x;
}

export function inRoom(x: number, z: number): boolean {
  return x >= ROOM_MIN && x <= ROOM_MAX && z >= ROOM_MIN && z <= ROOM_MAX;
}

export function manhattan(ax: number, az: number, bx: number, bz: number): number {
  return Math.abs(ax - bx) + Math.abs(az - bz);
}

const PATTERN_WALLS: readonly (readonly [number, number][])[] = [
  [[2, 2], [4, 2], [2, 4], [4, 4]],
  [[3, 2], [2, 3], [4, 3], [3, 4]],
  [[2, 1], [2, 2], [2, 3], [4, 1], [4, 2], [4, 3]],
];

export function buildPatternGrid(pattern: number): number[] {
  const grid = new Array<number>(GRID * GRID).fill(0);
  for (let z = 0; z < GRID; z += 1) {
    for (let x = 0; x < GRID; x += 1) {
      if (!inRoom(x, z)) grid[idxOf(x, z)] = 1;
    }
  }
  const walls = PATTERN_WALLS[((pattern % PATTERN_WALLS.length) + PATTERN_WALLS.length) % PATTERN_WALLS.length] ?? [];
  for (const [x, z] of walls) grid[idxOf(x, z)] = 1;
  grid[idxOf(PORTAL_POS.x, PORTAL_POS.z)] = 0;
  return grid;
}

export function reachableFrom(grid: readonly number[], sx: number, sz: number): Set<number> {
  const seen = new Set<number>();
  if (!inRoom(sx, sz) || grid[idxOf(sx, sz)] !== 0) return seen;
  const q: [number, number][] = [[sx, sz]];
  seen.add(idxOf(sx, sz));
  while (q.length > 0) {
    const [x, z] = q.shift() as [number, number];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const nz = z + dz;
      const ni = idxOf(nx, nz);
      if (!inRoom(nx, nz) || grid[ni] !== 0 || seen.has(ni)) continue;
      seen.add(ni);
      q.push([nx, nz]);
    }
  }
  return seen;
}

/** 广度优先寻找从 (sx,sz) 到满足 goal 的格子的第一步；blocked(ix,iz) 为不可通行格（不含起点）。 */
export function bfsNextStep(
  grid: readonly number[],
  sx: number,
  sz: number,
  goal: (x: number, z: number) => boolean,
  blocked?: (x: number, z: number) => boolean,
): Pos | null {
  if (!inRoom(sx, sz) || grid[idxOf(sx, sz)] !== 0) return null;
  if (goal(sx, sz)) return null;
  const start = idxOf(sx, sz);
  const prev = new Int16Array(GRID * GRID).fill(-1);
  prev[start] = start;
  const q: number[] = [start];
  let head = 0;
  let found = -1;
  while (head < q.length && found < 0) {
    const cur = q[head] as number;
    head += 1;
    const cx = cur % GRID;
    const cz = Math.floor(cur / GRID);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (!inRoom(nx, nz)) continue;
      const ni = idxOf(nx, nz);
      if (grid[ni] !== 0 || prev[ni] !== -1) continue;
      if (blocked && blocked(nx, nz)) continue;
      prev[ni] = cur;
      if (goal(nx, nz)) {
        found = ni;
        break;
      }
      q.push(ni);
    }
  }
  if (found < 0) return null;
  let cur = found;
  while (prev[cur] !== start && prev[cur] !== -1) cur = prev[cur] as number;
  return { x: cur % GRID, z: Math.floor(cur / GRID) };
}

export function enemyAt(state: Pick<RogueState, 'enemies'>, x: number, z: number): EnemyState | undefined {
  return state.enemies.find((e) => e.x === x && e.z === z);
}

export function availableBlessings(blessings: readonly string[]): BlessingDef[] {
  const owned = new Set(blessings);
  return BLESSING_DEFS.filter((b) => !owned.has(b.id));
}

// ---------------------------------------------------------------------------- 层生成

function scaledEnemy(uid: number, type: EnemyType, floor: number): EnemyState {
  const def = ENEMY_DEFS[type];
  const hpScale = 1 + 0.18 * (floor - 1);
  const atkScale = 1 + 0.09 * (floor - 1);
  const hp = Math.round(def.hp * hpScale);
  return {
    uid,
    type,
    name: def.name,
    nameEn: def.nameEn,
    x: 0,
    z: 0,
    hp,
    maxHp: hp,
    atk: Math.round(def.atk * atkScale),
    speed: def.speed,
    actEvery: def.actEvery,
    ranged: def.ranged,
    boss: def.boss,
    score: def.score + Math.round(floor * 6),
    gold: def.gold + Math.floor(floor / 2),
  };
}

function pickEnemyTypes(theme: ThemeId, floor: number, seed: number): EnemyType[] {
  const rng = mulberry32(seed);
  const pool = THEME_ENEMIES[theme].filter((t) => (t === 'golem' ? floor >= 2 : true));
  const isBossFloor = floor % 5 === 0;
  const count = isBossFloor ? 3 : Math.min(6, 2 + floor);
  const types: EnemyType[] = [];
  if (isBossFloor) {
    types.push('boss-cube');
    const minionPool = pool.filter((t) => t !== 'golem');
    for (let i = 0; i < 2; i += 1) {
      const pick = minionPool[Math.floor(rng() * minionPool.length)] ?? 'slime';
      types.push(pick);
    }
    return types;
  }
  for (let i = 0; i < count; i += 1) {
    const pick = pool[Math.floor(rng() * pool.length)] ?? 'slime';
    types.push(pick);
  }
  return types;
}

function generateFloor(state: RogueState, floor: number): void {
  const theme = themeForFloor(state.startTheme, floor);
  const seed = (state.seed ^ Math.imul(floor, 0x9e3779b1)) >>> 0;
  const rng = mulberry32(seed);
  const types = pickEnemyTypes(theme, floor, (seed ^ 0x51ed270b) >>> 0);
  const startPattern = seed % PATTERN_WALLS.length;
  let grid = buildPatternGrid(startPattern);
  let candidates: Pos[] = [];
  for (let p = 0; p < PATTERN_WALLS.length; p += 1) {
    const g = buildPatternGrid(startPattern + p);
    const reach = reachableFrom(g, HERO_SPAWN.x, HERO_SPAWN.z);
    const list: Pos[] = [];
    for (let z = ROOM_MIN; z <= ROOM_MAX; z += 1) {
      for (let x = ROOM_MIN; x <= ROOM_MAX; x += 1) {
        if (g[idxOf(x, z)] !== 0 || !reach.has(idxOf(x, z))) continue;
        if (x === HERO_SPAWN.x && z === HERO_SPAWN.z) continue;
        if (x === PORTAL_POS.x && z === PORTAL_POS.z) continue;
        if (manhattan(x, z, HERO_SPAWN.x, HERO_SPAWN.z) < 2) continue;
        list.push({ x, z });
      }
    }
    if (list.length >= types.length + 2) {
      grid = g;
      candidates = list;
      break;
    }
  }
  const shuffled = shuffle(candidates, seed ^ 0x2545f491);
  const enemies: EnemyState[] = [];
  let uid = state.nextUid;
  for (let i = 0; i < types.length; i += 1) {
    const pos = shuffled[i];
    const type = types[i] as EnemyType;
    const e = scaledEnemy(uid, type, floor);
    if (pos) {
      e.x = pos.x;
      e.z = pos.z;
    }
    uid += 1;
    enemies.push(e);
  }
  state.nextUid = uid;
  state.theme = theme;
  state.floor = floor;
  state.grid = grid;
  state.enemies = enemies;
  state.hero.x = HERO_SPAWN.x;
  state.hero.z = HERO_SPAWN.z;
  state.hero.facingX = 0;
  state.hero.facingZ = -1;
}

function enterFloor(state: RogueState, floor: number): void {
  state.floor = floor;
  state.phase = 'battle';
  state.blessingChoices = [];
  state.floorAwarded = false;
  state.cooldowns = { nova: 0, whirl: 0, guard: 0 };
  generateFloor(state, floor);
  const stats = heroStats(state);
  state.hero.hp = Math.min(stats.maxHp, state.hero.hp);
  const heal = Math.min(stats.maxHp - state.hero.hp, 12 + floor * 2);
  const events: RogueEvent[] = [{ type: 'floor', floor, theme: state.theme, x: state.hero.x, z: state.hero.z }];
  if (heal > 0) {
    state.hero.hp += heal;
    events.push({ type: 'heal', amount: heal, x: state.hero.x, z: state.hero.z });
  }
  if (state.blessings.includes('holy-wall')) {
    state.hero.shield += 12;
    events.push({ type: 'shield', amount: 12, x: state.hero.x, z: state.hero.z });
  }
  state.lastEvents = events;
}

// ---------------------------------------------------------------------------- 创建 / 每日

export function createRogue(mode: RogueMode, theme: ThemeId, opts: CreateRogueOptions = {}): RogueState {
  let startTheme: ThemeId = theme;
  let seed: number;
  let dateKey: string | null = null;
  let scoreMult: number;
  if (mode === 'daily') {
    const dk = opts.dateKey ?? '1970-01-01';
    const info = dailyInfo(dk);
    startTheme = info.theme;
    seed = info.seed;
    dateKey = dk;
    scoreMult = info.scoreMult;
  } else {
    startTheme = ROGUE_THEMES.includes(theme) ? theme : 'dungeon';
    seed = (opts.seed ?? fnv1a(`rogue3d:${mode}:${startTheme}`)) >>> 0;
    scoreMult = MODE_DEFS[mode].scoreMult;
  }
  const stats = heroStats({ blessings: [] });
  const state: RogueState = {
    mode,
    theme: startTheme,
    startTheme,
    dateKey,
    seed,
    floor: 0,
    phase: 'battle',
    finished: false,
    scoreMult,
    grid: buildPatternGrid(0),
    hero: { x: HERO_SPAWN.x, z: HERO_SPAWN.z, hp: stats.maxHp, shield: 0, gold: 0, facingX: 0, facingZ: -1 },
    enemies: [],
    portal: { ...PORTAL_POS },
    blessings: [],
    blessingChoices: [],
    turn: 0,
    turns: 0,
    nextUid: 1,
    cooldowns: { nova: 0, whirl: 0, guard: 0 },
    score: 0,
    gold: 0,
    kills: 0,
    floorsCleared: 0,
    floorAwarded: false,
    lastEvents: [],
    result: null,
  };
  enterFloor(state, 1);
  return state;
}

// ---------------------------------------------------------------------------- 祝福选择

function rollBlessingChoices(state: RogueState): string[] {
  const pool = availableBlessings(state.blessings).map((b) => b.id);
  const seed = (state.seed ^ Math.imul(state.floor + 1, 0x85ebca6b) ^ 0x5bd1e995) >>> 0;
  return shuffle(pool, seed).slice(0, Math.min(3, pool.length));
}

export interface TurnOutcome {
  ok: boolean;
  reason?: 'finished' | 'phase' | 'blocked' | 'cooldown' | 'invalid' | 'not-available';
  events: RogueEvent[];
}

function fail(reason: NonNullable<TurnOutcome['reason']>, state?: RogueState): TurnOutcome {
  return { ok: false, reason, events: state ? state.lastEvents.slice() : [] };
}

// ---------------------------------------------------------------------------- 战斗结算

function addScore(state: RogueState, base: number): number {
  const stats = heroStats(state);
  const amount = Math.round(base * state.scoreMult * (1 + stats.scoreBonus));
  state.score += amount;
  return amount;
}

function addGold(state: RogueState, base: number): number {
  const stats = heroStats(state);
  const amount = Math.round(base * (1 + stats.goldBonus));
  state.gold += amount;
  state.hero.gold = state.gold;
  return amount;
}

function removeDeadAndReward(state: RogueState, events: RogueEvent[]): void {
  const stats = heroStats(state);
  const survivors: EnemyState[] = [];
  for (const e of state.enemies) {
    if (e.hp > 0) {
      survivors.push(e);
      continue;
    }
    state.kills += 1;
    const gainedScore = addScore(state, e.score);
    const gainedGold = addGold(state, e.gold);
    events.push({ type: 'kill', enemy: e.uid, enemyType: e.type, x: e.x, z: e.z, amount: gainedScore, id: String(gainedGold) });
    if (stats.lifesteal > 0 && state.hero.hp < stats.maxHp && state.hero.hp > 0) {
      const heal = Math.min(stats.lifesteal, stats.maxHp - state.hero.hp);
      state.hero.hp += heal;
      events.push({ type: 'heal', amount: heal, x: state.hero.x, z: state.hero.z });
    }
  }
  state.enemies = survivors;
}

function finishRogue(state: RogueState, reason: RogueEndReason): RogueResult {
  if (state.result) return state.result;
  if (reason === 'victory') {
    addScore(state, 600);
    addGold(state, 100);
  }
  const stats = heroStats(state);
  const stars = reason === 'quit' ? 0 : starsForScore(state.mode, state.score);
  const result: RogueResult = {
    mode: state.mode,
    theme: state.startTheme,
    dateKey: state.dateKey,
    score: state.score,
    stars,
    floor: state.floor,
    floorsCleared: state.floorsCleared,
    kills: state.kills,
    gold: state.gold,
    turns: state.turns,
    hp: Math.max(0, state.hero.hp),
    maxHp: stats.maxHp,
    blessings: state.blessings.slice(),
    builds: activeBuilds(state.blessings).map((b) => b.id),
    won: reason === 'victory',
    reason,
  };
  state.finished = true;
  state.phase = reason === 'victory' ? 'victory' : 'defeat';
  state.result = result;
  state.lastEvents.push({ type: reason === 'victory' ? 'victory' : 'defeat' });
  return result;
}

function resolveClearedFloor(state: RogueState, events: RogueEvent[]): boolean {
  if (state.enemies.length > 0) return false;
  if (!state.floorAwarded) {
    state.floorAwarded = true;
    state.floorsCleared += 1;
    const bonus = addScore(state, 60 * state.floor + 40);
    addGold(state, 15 + state.floor * 3);
    events.push({ type: 'floor-clear', floor: state.floor, amount: bonus });
  }
  if (state.floor >= FINAL_FLOOR && state.mode !== 'endless') {
    finishRogue(state, 'victory');
    events.push({ type: 'victory' });
    return true;
  }
  if (state.floor % 2 === 0) {
    const choices = rollBlessingChoices(state);
    if (choices.length > 0) {
      state.phase = 'blessing';
      state.blessingChoices = choices;
      events.push({ type: 'blessing', floor: state.floor });
      return true;
    }
  }
  state.phase = 'cleared';
  events.push({ type: 'portal', floor: state.floor, x: PORTAL_POS.x, z: PORTAL_POS.z });
  return true;
}

function rollCrit(state: RogueState, salt: number): boolean {
  const stats = heroStats(state);
  const rng = mulberry32((state.seed ^ Math.imul(state.turn + 1, 0x27d4eb2d) ^ Math.imul(salt + 1, 0x165667b1)) >>> 0);
  return rng() < stats.crit;
}

function hitEnemy(state: RogueState, e: EnemyState, baseMult: number, events: RogueEvent[], salt: number, allowCrit: boolean): void {
  const stats = heroStats(state);
  const crit = allowCrit && rollCrit(state, salt);
  const dmg = Math.max(1, Math.round(stats.atk * baseMult * (crit ? CRIT_MULT : 1)));
  e.hp = Math.max(0, e.hp - dmg);
  events.push({ type: 'hero-hit', enemy: e.uid, enemyType: e.type, x: e.x, z: e.z, amount: dmg, crit });
}

function heroAutoAttack(state: RogueState, events: RogueEvent[]): void {
  const stats = heroStats(state);
  const targets = state.enemies.filter((e) => manhattan(state.hero.x, state.hero.z, e.x, e.z) <= stats.range);
  if (targets.length === 0) return;
  if (stats.aoeAttack) {
    for (let i = 0; i < targets.length; i += 1) hitEnemy(state, targets[i] as EnemyState, 1, events, i, true);
  } else {
    const sorted = targets.slice().sort((a, b) => a.hp - b.hp || a.uid - b.uid);
    hitEnemy(state, sorted[0] as EnemyState, 1, events, 0, true);
  }
  removeDeadAndReward(state, events);
}

function enemyPhase(state: RogueState, events: RogueEvent[]): void {
  const stats = heroStats(state);
  const snapshot = state.enemies.slice();
  for (const e of snapshot) {
    if (state.finished || state.hero.hp <= 0) break;
    if (e.hp <= 0 || !state.enemies.includes(e)) continue;
    if (e.actEvery > 1 && state.turn % e.actEvery !== 0) continue;
    const dist = manhattan(e.x, e.z, state.hero.x, state.hero.z);
    if (dist <= (e.ranged ? 2 : 1)) {
      const raw = Math.max(1, e.atk - stats.def);
      const absorbed = Math.min(state.hero.shield, raw);
      state.hero.shield -= absorbed;
      const dmg = raw - absorbed;
      state.hero.hp = Math.max(0, state.hero.hp - dmg);
      events.push({ type: 'enemy-hit', enemy: e.uid, enemyType: e.type, x: state.hero.x, z: state.hero.z, amount: dmg, crit: false, id: String(absorbed) });
      if (state.hero.hp <= 0) {
        finishRogue(state, 'defeat');
        events.push({ type: 'defeat' });
        return;
      }
      continue;
    }
    const occupied = new Set<number>();
    for (const o of state.enemies) if (o !== e) occupied.add(idxOf(o.x, o.z));
    for (let step = 0; step < e.speed; step += 1) {
      const from = { x: e.x, z: e.z };
      const next = bfsNextStep(
        state.grid,
        e.x,
        e.z,
        (x, z) => manhattan(x, z, state.hero.x, state.hero.z) <= 1,
        (x, z) => occupied.has(idxOf(x, z)) || (x === state.hero.x && z === state.hero.z),
      );
      if (!next) break;
      occupied.delete(idxOf(from.x, from.z));
      occupied.add(idxOf(next.x, next.z));
      e.x = next.x;
      e.z = next.z;
      events.push({ type: 'enemy-move', enemy: e.uid, enemyType: e.type, x: e.x, z: e.z, tx: from.x, tz: from.z });
    }
  }
  if (state.finished) return;
  if (stats.regen > 0 && state.hero.hp > 0 && state.hero.hp < stats.maxHp) {
    const heal = Math.min(stats.regen, stats.maxHp - state.hero.hp);
    state.hero.hp += heal;
    events.push({ type: 'heal', amount: heal, x: state.hero.x, z: state.hero.z });
  }
}

function endTurn(state: RogueState): void {
  state.turn += 1;
  state.turns = state.turn;
  for (const id of SKILL_IDS) {
    if (state.cooldowns[id] > 0) state.cooldowns[id] -= 1;
  }
  state.hero.gold = state.gold;
}

function finishAction(state: RogueState, events: RogueEvent[]): TurnOutcome {
  state.lastEvents = events;
  return { ok: true, events: events.slice() };
}

function afterHeroAction(state: RogueState, events: RogueEvent[]): boolean {
  heroAutoAttack(state, events);
  if (resolveClearedFloor(state, events)) return true;
  enemyPhase(state, events);
  if (state.finished) return true;
  endTurn(state);
  return false;
}

// ---------------------------------------------------------------------------- 玩家指令

export function moveHero(state: RogueState, dx: number, dz: number): TurnOutcome {
  if (state.finished) return fail('finished', state);
  if (state.phase !== 'battle') return fail('phase', state);
  if (!Number.isFinite(dx) || !Number.isFinite(dz)) return fail('invalid', state);
  if (!Number.isInteger(dx) || !Number.isInteger(dz)) return fail('invalid', state);
  if (Math.abs(dx) + Math.abs(dz) !== 1) return fail('invalid', state);
  const sx = dx;
  const sz = dz;
  const nx = state.hero.x + sx;
  const nz = state.hero.z + sz;
  if (!inRoom(nx, nz) || state.grid[idxOf(nx, nz)] !== 0) return fail('blocked', state);
  if (enemyAt(state, nx, nz)) return fail('blocked', state);
  const events: RogueEvent[] = [{ type: 'hero-move', tx: state.hero.x, tz: state.hero.z, x: nx, z: nz }];
  state.hero.x = nx;
  state.hero.z = nz;
  state.hero.facingX = sx;
  state.hero.facingZ = sz;
  afterHeroAction(state, events);
  return finishAction(state, events);
}

export function waitTurn(state: RogueState): TurnOutcome {
  if (state.finished) return fail('finished', state);
  if (state.phase !== 'battle') return fail('phase', state);
  const events: RogueEvent[] = [];
  afterHeroAction(state, events);
  return finishAction(state, events);
}

export function castSkill(state: RogueState, id: SkillId): TurnOutcome {
  if (state.finished) return fail('finished', state);
  if (state.phase !== 'battle') return fail('phase', state);
  if (!SKILL_IDS.includes(id)) return fail('invalid', state);
  if (state.cooldowns[id] > 0) return fail('cooldown', state);
  const stats = heroStats(state);
  const events: RogueEvent[] = [{ type: 'skill', skill: id, x: state.hero.x, z: state.hero.z }];
  state.cooldowns[id] = Math.max(1, SKILL_DEFS[id].cd - stats.cooldownReduce);
  if (id === 'nova') {
    const targets = state.enemies.filter((e) => manhattan(state.hero.x, state.hero.z, e.x, e.z) <= stats.novaRadius);
    const mult = stats.novaMult + stats.skillBonus;
    for (let i = 0; i < targets.length; i += 1) hitEnemy(state, targets[i] as EnemyState, mult, events, i + 3, true);
    removeDeadAndReward(state, events);
  } else if (id === 'whirl') {
    const targets = state.enemies.filter((e) => manhattan(state.hero.x, state.hero.z, e.x, e.z) <= 1);
    const mult = stats.whirlMult + stats.skillBonus;
    for (let i = 0; i < targets.length; i += 1) hitEnemy(state, targets[i] as EnemyState, mult, events, i + 7, true);
    removeDeadAndReward(state, events);
  } else {
    state.hero.shield += stats.guardShield;
    events.push({ type: 'shield', amount: stats.guardShield, x: state.hero.x, z: state.hero.z });
    if (state.hero.hp < stats.maxHp) {
      const heal = Math.min(stats.guardHeal, stats.maxHp - state.hero.hp);
      state.hero.hp += heal;
      events.push({ type: 'heal', amount: heal, x: state.hero.x, z: state.hero.z });
    }
  }
  if (resolveClearedFloor(state, events)) {
    state.lastEvents = events;
    return { ok: true, events: events.slice() };
  }
  afterHeroAction(state, events);
  return finishAction(state, events);
}

export function chooseBlessing(state: RogueState, id: string): TurnOutcome {
  if (state.finished) return fail('finished', state);
  if (state.phase !== 'blessing') return fail('phase', state);
  if (!state.blessingChoices.includes(id) || state.blessings.includes(id) || !BLESSING_BY_ID.has(id)) return fail('not-available', state);
  const events: RogueEvent[] = [{ type: 'blessing-picked', id, floor: state.floor }];
  state.blessings.push(id);
  if (id === 'life-spring') {
    state.hero.hp += 25;
    events.push({ type: 'heal', amount: 25, x: state.hero.x, z: state.hero.z });
  }
  if (id === 'holy-wall') {
    state.hero.shield += 12;
    events.push({ type: 'shield', amount: 12, x: state.hero.x, z: state.hero.z });
  }
  const stats = heroStats(state);
  state.hero.hp = Math.min(state.hero.hp, stats.maxHp);
  enterFloor(state, state.floor + 1);
  const merged = events.concat(state.lastEvents);
  state.lastEvents = merged;
  return { ok: true, events: merged.slice() };
}

export function descend(state: RogueState): TurnOutcome {
  if (state.finished) return fail('finished', state);
  if (state.phase !== 'cleared') return fail('phase', state);
  const prev = state.lastEvents.slice();
  enterFloor(state, state.floor + 1);
  const merged = prev.concat(state.lastEvents);
  state.lastEvents = merged;
  return { ok: true, events: merged.slice() };
}

export function quitRogue(state: RogueState): RogueResult {
  return finishRogue(state, 'quit');
}

// ---------------------------------------------------------------------------- 自动 AI / 测试

const AUTO_BLESSING_PRIORITY = [
  'frost-nova', 'grimoire', 'flame-blade', 'hawk-eye', 'star-whirl', 'vamp-fang',
  'holy-wall', 'thorn-mail', 'life-spring', 'long-spear', 'wind-boots', 'midas-touch',
];

/** 确定性自动走一步（祝福选最优 / 传送门自动下层 / 战斗放技能或走近敌人）。返回是否推进。 */
export function autoStep(state: RogueState): boolean {
  if (state.finished) return false;
  if (state.phase === 'blessing') {
    const pick = AUTO_BLESSING_PRIORITY.find((id) => state.blessingChoices.includes(id)) ?? state.blessingChoices[0];
    return typeof pick === 'string' && chooseBlessing(state, pick).ok;
  }
  if (state.phase === 'cleared') return descend(state).ok;
  if (state.phase !== 'battle') return false;
  const stats = heroStats(state);
  const dist = (e: EnemyState): number => manhattan(state.hero.x, state.hero.z, e.x, e.z);
  const adjacent = state.enemies.filter((e) => dist(e) <= stats.range);
  const inNova = state.enemies.filter((e) => dist(e) <= stats.novaRadius);
  const near = state.enemies.filter((e) => dist(e) <= 3);
  if (state.cooldowns.guard === 0 && near.length > 0 && (state.hero.hp < stats.maxHp * 0.65 || (adjacent.length > 0 && state.hero.shield <= 0))) {
    if (castSkill(state, 'guard').ok) return true;
  }
  if (state.cooldowns.nova === 0 && inNova.length >= 1) {
    if (castSkill(state, 'nova').ok) return true;
  }
  if (state.cooldowns.whirl === 0 && adjacent.length >= 1) {
    if (castSkill(state, 'whirl').ok) return true;
  }
  if (adjacent.length >= 1) return waitTurn(state).ok;
  if (state.enemies.length === 0) return waitTurn(state).ok;
  const target = state.enemies.slice().sort((a, b) => dist(a) - dist(b) || a.uid - b.uid)[0] as EnemyState;
  const enemySet = new Set<number>(state.enemies.map((e) => idxOf(e.x, e.z)));
  const step = bfsNextStep(
    state.grid,
    state.hero.x,
    state.hero.z,
    (x, z) => manhattan(x, z, target.x, target.z) <= stats.range,
    (x, z) => enemySet.has(idxOf(x, z)),
  );
  if (step) return moveHero(state, step.x - state.hero.x, step.z - state.hero.z).ok;
  return waitTurn(state).ok;
}

export function autoFinish(state: RogueState, maxSteps = 8000): RogueResult {
  let guard = 0;
  while (!state.finished && guard < maxSteps) {
    guard += 1;
    if (!autoStep(state)) break;
  }
  if (!state.finished) return finishRogue(state, 'quit');
  return state.result as RogueResult;
}

export function simulateRogue(mode: RogueMode, theme: ThemeId, opts: CreateRogueOptions = {}): RogueResult {
  return autoFinish(createRogue(mode, theme, opts));
}


