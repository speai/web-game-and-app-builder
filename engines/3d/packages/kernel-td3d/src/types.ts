// 立体塔防内核：类型与常量（纯数据、零依赖、零时钟）。

export type ThemeId = 'grass' | 'snow' | 'lava';
export type TowerType = 'arrow' | 'cannon' | 'frost' | 'tesla' | 'flame';
export type EnemyType = 'slime' | 'runner' | 'brute' | 'shield' | 'wisp' | 'splitter' | 'shaman' | 'titan';
export type TdMode = 'campaign' | 'endless' | 'daily';
export type TdPhase = 'idle' | 'playing' | 'victory' | 'defeat';

export const COLS = 13;
export const ROWS = 9;
export const CELL_COUNT = COLS * ROWS;
export const MAX_TOWER_LEVEL = 3;
export const SELL_REFUND = 0.7;
export const WAVE_FIRST_PREP_MS = 2200;
export const WAVE_NEXT_PREP_MS = 1600;
export const ENDLESS_MAX_WAVES = 60;
export const DAILY_WAVES = 12;

export type Dir4 = 0 | 1 | 2 | 3; // 上、右、下、左

export interface MapDef {
  readonly id: ThemeId;
  readonly cols: number;
  readonly rows: number;
  readonly theme: ThemeId;
  readonly nameZh: string;
  readonly nameEn: string;
  /** 9 行 × 13 字符：S 出生点、G 终点、. 可建可走、# 障碍 */
  readonly grid: readonly string[];
  readonly spawnCol: number;
  readonly spawnRow: number;
  readonly goalCol: number;
  readonly goalRow: number;
}

export interface WaveEntryDef {
  readonly enemy: EnemyType;
  readonly count: number;
  readonly intervalMs: number;
  readonly delayMs: number;
}

export interface WaveDef {
  readonly entries: readonly WaveEntryDef[];
}

export interface LevelDef {
  readonly id: string;
  readonly theme: ThemeId;
  readonly chapter: number;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly mapId: ThemeId;
  readonly startGold: number;
  readonly lives: number;
  readonly hpScale: number;
  readonly waveHpStep: number;
  readonly waves: readonly WaveDef[];
}

export interface TowerDef {
  readonly type: TowerType;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly cost: number;
  readonly descZh: string;
  readonly fx: 'orb' | 'pulse' | 'chain' | 'flame';
  readonly glyph: string;
}

export interface EnemyDef {
  readonly type: EnemyType;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly hp: number;
  readonly speed: number;
  readonly armor: number;
  readonly gold: number;
  readonly leak: number;
  readonly flying: boolean;
  readonly scale: number;
  readonly descZh: string;
}

export interface SpawnItem {
  atMs: number;
  enemy: EnemyType;
  order: number;
}

export interface TowerStats {
  range: number;
  damage: number;
  fireMs: number;
  splash: number;
  slowFactor: number;
  slowMs: number;
  chain: number;
  chainRange: number;
  chainFalloff: number;
  burnDps: number;
  burnMs: number;
}

export interface TowerState {
  id: number;
  type: TowerType;
  level: number;
  col: number;
  row: number;
  cell: number;
  x: number;
  z: number;
  cooldownMs: number;
  spent: number;
  kills: number;
  fireCount: number;
  lastShotAtMs: number;
}

export interface EnemyState {
  id: number;
  type: EnemyType;
  hp: number;
  maxHp: number;
  armor: number;
  speed: number;
  reward: number;
  leak: number;
  flying: boolean;
  scale: number;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  cell: number;
  slowMs: number;
  slowFactor: number;
  burnMs: number;
  burnDps: number;
  burnTickMs: number;
  healCdMs: number;
  alive: boolean;
  splitChild: boolean;
  spawnedAtMs: number;
}

export interface TdResult {
  mode: TdMode;
  levelId: string;
  theme: ThemeId;
  won: boolean;
  reason: 'victory' | 'defeat' | 'quit';
  score: number;
  stars: number;
  wavesCleared: number;
  kills: number;
  lives: number;
  maxLives: number;
  timeMs: number;
  goldEarned: number;
  towersBuilt: number;
}

export interface FlowField {
  /** 每格到终点的最短步数（-1 不可达） */
  dist: Int16Array;
  /** 每格沿最短路前进的方向（-1 = 终点或不可达） */
  nextDir: Int8Array;
  reachable: boolean;
}

export interface TdState {
  phase: TdPhase;
  mode: TdMode;
  levelId: string;
  theme: ThemeId;
  map: MapDef;
  seed: number;
  dailyKey: string | null;
  lives: number;
  maxLives: number;
  gold: number;
  goldEarned: number;
  kills: number;
  wavesCleared: number;
  towersBuilt: number;
  timeMs: number;
  waveIndex: number;
  wavePhase: 'prep' | 'spawning' | 'clearing';
  prepMs: number;
  waveClockMs: number;
  spawnQueue: SpawnItem[];
  waves: WaveDef[];
  endless: boolean;
  hpScale: number;
  waveHpStep: number;
  speedScale: number;
  flow: FlowField;
  blocked: Uint8Array;
  towers: TowerState[];
  enemies: EnemyState[];
  nextId: number;
  events: TdEvent[];
  result: TdResult | null;
  pathVersion: number;
  autoSeq: number;
}

export type TowerFireFx = 'orb' | 'pulse' | 'chain' | 'flame';

export interface TdHitInfo {
  enemyId: number;
  x: number;
  z: number;
  amount: number;
  killed: boolean;
}

export type TdEvent =
  | { type: 'wave-start'; wave: number; total: number | null; entries: Array<{ enemy: EnemyType; count: number }>; boss: boolean }
  | { type: 'wave-clear'; wave: number; bonus: number; wavesCleared: number }
  | { type: 'enemy-spawn'; enemyId: number; enemy: EnemyType; x: number; z: number; hp: number; maxHp: number; flying: boolean; split: boolean }
  | { type: 'enemy-hit'; enemyId: number; enemy: EnemyType; x: number; z: number; amount: number; towerId: number; towerType: TowerType; killed: boolean }
  | { type: 'enemy-die'; enemyId: number; enemy: EnemyType; x: number; z: number; reward: number }
  | { type: 'enemy-leak'; enemyId: number; enemy: EnemyType; leak: number; lives: number }
  | { type: 'enemy-heal'; enemyId: number; x: number; z: number; radius: number; targets: number[] }
  | { type: 'tower-build'; towerId: number; tower: TowerType; col: number; row: number; x: number; z: number; cost: number }
  | { type: 'tower-upgrade'; towerId: number; tower: TowerType; col: number; row: number; level: number; cost: number; x: number; z: number }
  | { type: 'tower-sell'; towerId: number; tower: TowerType; col: number; row: number; refund: number; x: number; z: number }
  | {
      type: 'tower-fire';
      towerId: number;
      tower: TowerType;
      level: number;
      x: number;
      z: number;
      fx: TowerFireFx;
      hits: TdHitInfo[];
    }
  | { type: 'gold'; amount: number; total: number; reason: 'kill' | 'wave' | 'sell' }
  | { type: 'life-lost'; lives: number; leak: number }
  | { type: 'victory'; result: TdResult }
  | { type: 'defeat'; result: TdResult };

export interface PlacementPreview {
  ok: boolean;
  reason: 'ok' | 'not_playing' | 'bounds' | 'terrain' | 'occupied' | 'gold' | 'would_block';
  col: number;
  row: number;
  cell: number;
  cost: number;
  range: number;
  onPath: boolean;
}

export interface BuildResult {
  ok: boolean;
  reason?: string;
  tower?: TowerState;
}

export interface SellResult {
  ok: boolean;
  refund?: number;
  reason?: string;
}

export interface UpgradeResult {
  ok: boolean;
  cost?: number;
  level?: number;
  reason?: string;
}

export interface SuggestedBuild {
  col: number;
  row: number;
  towerType: TowerType;
  score: number;
  coverage: number;
}

export interface SuggestedAction {
  kind: 'build' | 'upgrade';
  col?: number;
  row?: number;
  towerType?: TowerType;
  towerId?: number;
  score: number;
}