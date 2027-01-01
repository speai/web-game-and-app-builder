// 立体塔防内核 @games3d/kernel-td3d
// 纯状态机、零依赖、零系统时钟：同一输入序列必得同一结果。
// 规则：13×9 网格 BFS 流场寻路；建塔占格，若堵死出生点到终点的唯一活路则拒绝；飞行怪直线穿越。
// 5 种塔（箭 / 炮 / 冰 / 雷 / 焰），8 种怪（史莱姆 / 幼狼 / 巨像 / 盾卫 / 精灵 / 裂变体 / 萨满 / 泰坦）。

import {
  CELL_COUNT,
  COLS,
  ENDLESS_MAX_WAVES,
  MAX_TOWER_LEVEL,
  ROWS,
  WAVE_FIRST_PREP_MS,
  WAVE_NEXT_PREP_MS,
  type BuildResult,
  type EnemyState,
  type EnemyType,
  type FlowField,
  type LevelDef,
  type MapDef,
  type PlacementPreview,
  type SellResult,
  type SpawnItem,
  type SuggestedAction,
  type SuggestedBuild,
  type TdEvent,
  type TdHitInfo,
  type TdMode,
  type TdResult,
  type TdState,
  type ThemeId,
  type TowerState,
  type TowerStats,
  type TowerType,
  type UpgradeResult,
  type WaveDef,
} from './types';
import {
  CELL_COUNT as CELLS,
  ENEMY_DEFS,
  LEVEL_IDS,
  LEVELS,
  MAPS,
  TOWER_DEFS,
  TOWER_TYPES,
  cellChar,
  cellIndex,
  getDailySetup,
  getLevelDef,
  hashString,
  indexCol,
  indexRow,
  makeEndlessWave,
  sellValue,
  towerStats,
  upgradeCost,
} from './levels';

export * from './types';
export * from './levels';

export const DIR_DC: readonly number[] = [0, 1, 0, -1];
export const DIR_DR: readonly number[] = [-1, 0, 1, 0];

export function clampCellCol(col: number): number {
  return Math.max(0, Math.min(COLS - 1, Math.floor(col)));
}

export function clampCellRow(row: number): number {
  return Math.max(0, Math.min(ROWS - 1, Math.floor(row)));
}

export function cellToWorld(col: number, row: number): { x: number; z: number } {
  return { x: col - (COLS - 1) / 2, z: row - (ROWS - 1) / 2 };
}

export function worldToCellIndex(x: number, z: number): number {
  const col = Math.max(0, Math.min(COLS - 1, Math.round(x + (COLS - 1) / 2)));
  const row = Math.max(0, Math.min(ROWS - 1, Math.round(z + (ROWS - 1) / 2)));
  return row * COLS + col;
}

export function worldToCell(x: number, z: number): { col: number; row: number } {
  const cell = worldToCellIndex(x, z);
  return { col: indexCol(cell), row: indexRow(cell) };
}

function makeFlow(map: MapDef, blocked: Uint8Array): FlowField {
  const dist = new Int16Array(CELL_COUNT).fill(-1);
  const nextDir = new Int8Array(CELL_COUNT).fill(-1);
  const goalIdx = cellIndex(map.goalCol, map.goalRow);
  const spawnIdx = cellIndex(map.spawnCol, map.spawnRow);
  const queue = new Int16Array(CELL_COUNT);
  let head = 0;
  let tail = 0;
  dist[goalIdx] = 0;
  queue[tail++] = goalIdx;
  while (head < tail) {
    const cur = queue[head++] ?? 0;
    const c = indexCol(cur);
    const r = indexRow(cur);
    const d0 = dist[cur] ?? 0;
    for (let d = 0; d < 4; d += 1) {
      const nc = c + (DIR_DC[d] ?? 0);
      const nr = r + (DIR_DR[d] ?? 0);
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
      const ni = nr * COLS + nc;
      if (dist[ni] !== -1) continue;
      const ch = cellChar(map, nc, nr);
      if (ch === '#' || blocked[ni] === 1) continue;
      dist[ni] = d0 + 1;
      queue[tail++] = ni;
    }
  }
  for (let cell = 0; cell < CELL_COUNT; cell += 1) {
    const dv = dist[cell] ?? -1;
    if (dv <= 0) continue;
    const c = indexCol(cell);
    const r = indexRow(cell);
    for (let d = 0; d < 4; d += 1) {
      const nc = c + (DIR_DC[d] ?? 0);
      const nr = r + (DIR_DR[d] ?? 0);
      if (nc < 0 || nc >= COLS || nr < 0 || nr >= ROWS) continue;
      const ni = nr * COLS + nc;
      if (dist[ni] === dv - 1) {
        nextDir[cell] = d;
        break;
      }
    }
  }
  return { dist, nextDir, reachable: (dist[spawnIdx] ?? -1) >= 0 };
}

/** 计算流场（BFS：每格到终点的最短步数与前进方向）。 */
export function computeFlowField(map: MapDef, blocked: Uint8Array = new Uint8Array(CELLS)): FlowField {
  return makeFlow(map, blocked);
}

export function createTdState(): TdState {
  const map = MAPS.grass;
  const blocked = new Uint8Array(CELL_COUNT);
  return {
    phase: 'idle',
    mode: 'campaign',
    levelId: 'grass-1',
    theme: 'grass',
    map,
    seed: 1,
    dailyKey: null,
    lives: 20,
    maxLives: 20,
    gold: 0,
    goldEarned: 0,
    kills: 0,
    wavesCleared: 0,
    towersBuilt: 0,
    timeMs: 0,
    waveIndex: 0,
    wavePhase: 'prep',
    prepMs: 0,
    waveClockMs: 0,
    spawnQueue: [],
    waves: [],
    endless: false,
    hpScale: 1,
    waveHpStep: 0.07,
    speedScale: 1,
    flow: makeFlow(map, blocked),
    blocked,
    towers: [],
    enemies: [],
    nextId: 1,
    events: [],
    result: null,
    pathVersion: 0,
    autoSeq: 0,
  };
}

export interface StartTdOptions {
  mode: TdMode;
  levelId?: string;
  theme?: ThemeId;
  dateKey?: string;
  seed?: number;
}

function ensureLevel(levelId?: string): LevelDef {
  const found = levelId ? getLevelDef(levelId) : undefined;
  const first = LEVELS[0];
  if (!first) throw new Error('kernel-td3d: no levels defined');
  return found ?? first;
}

/** 开始一局（campaign / endless / daily）。 */
export function startTd(state: TdState, opts: StartTdOptions): TdState {
  const mode = opts.mode;
  let theme: ThemeId = opts.theme ?? 'grass';
  let levelId = opts.levelId ?? 'grass-1';
  let gold = 240;
  let lives = 20;
  let hpScale = 1;
  let waveHpStep = 0.07;
  let waves: WaveDef[] = [];
  let endless = false;
  let seed = opts.seed ?? hashString(`td3d:${mode}:${levelId}`);
  let dailyKey: string | null = null;

  if (mode === 'campaign') {
    const lvl = ensureLevel(opts.levelId);
    theme = lvl.theme;
    levelId = lvl.id;
    gold = lvl.startGold;
    lives = lvl.lives;
    hpScale = lvl.hpScale;
    waveHpStep = lvl.waveHpStep;
    waves = [...lvl.waves];
    seed = opts.seed ?? hashString(`td3d:campaign:${lvl.id}`);
  } else if (mode === 'daily') {
    dailyKey = opts.dateKey ?? '1970-01-01';
    const setup = getDailySetup(dailyKey);
    theme = setup.theme;
    levelId = `daily-${dailyKey}`;
    gold = setup.startGold;
    lives = setup.lives;
    hpScale = setup.hpScale;
    waveHpStep = setup.waveHpStep;
    waves = [...setup.waves];
    seed = opts.seed ?? setup.seed;
  } else {
    theme = opts.theme ?? 'grass';
    levelId = `endless-${theme}`;
    gold = 260;
    lives = 20;
    hpScale = 1;
    waveHpStep = 0.1;
    waves = [];
    endless = true;
    seed = opts.seed ?? hashString(`td3d:endless:${theme}`);
  }

  const map = MAPS[theme];
  const blocked = new Uint8Array(CELL_COUNT);
  state.phase = 'playing';
  state.mode = mode;
  state.levelId = levelId;
  state.theme = theme;
  state.map = map;
  state.seed = seed >>> 0;
  state.dailyKey = dailyKey;
  state.lives = lives;
  state.maxLives = lives;
  state.gold = gold;
  state.goldEarned = 0;
  state.kills = 0;
  state.wavesCleared = 0;
  state.towersBuilt = 0;
  state.timeMs = 0;
  state.waveIndex = 0;
  state.wavePhase = 'prep';
  state.prepMs = WAVE_FIRST_PREP_MS;
  state.waveClockMs = 0;
  state.spawnQueue = [];
  state.waves = waves;
  state.endless = endless;
  state.hpScale = hpScale;
  state.waveHpStep = waveHpStep;
  state.speedScale = 1;
  state.blocked = blocked;
  state.flow = makeFlow(map, blocked);
  state.towers = [];
  state.enemies = [];
  state.nextId = 1;
  state.events = [];
  state.result = null;
  state.pathVersion = 0;
  state.autoSeq = 0;
  return state;
}

export function drainTdEvents(state: TdState): TdEvent[] {
  const out = state.events;
  state.events = [];
  return out;
}

export function totalWaves(state: TdState): number | null {
  return state.endless ? null : state.waves.length;
}

function currentWave(state: TdState): WaveDef {
  if (state.endless) {
    while (state.waves.length <= state.waveIndex && state.waves.length < ENDLESS_MAX_WAVES) {
      state.waves.push(makeEndlessWave(state.waves.length, state.seed));
    }
  }
  const wv = state.waves[state.waveIndex];
  if (wv) return wv;
  return makeEndlessWave(state.waveIndex, state.seed);
}

/** 当前波次的敌人预告（供 UI / 提示）。 */
export function wavePreview(state: TdState): Array<{ enemy: EnemyType; count: number }> {
  const wave = currentWave(state);
  const acc = new Map<EnemyType, number>();
  for (const e of wave.entries) acc.set(e.enemy, (acc.get(e.enemy) ?? 0) + e.count);
  return [...acc.entries()].map(([enemy, count]) => ({ enemy, count }));
}

function startWave(state: TdState): void {
  const wave = currentWave(state);
  const queue: SpawnItem[] = [];
  let order = 0;
  for (const entry of wave.entries) {
    for (let i = 0; i < entry.count; i += 1) {
      queue.push({ atMs: entry.delayMs + i * entry.intervalMs, enemy: entry.enemy, order: order++ });
    }
  }
  queue.sort((a, b) => a.atMs - b.atMs || a.order - b.order);
  state.spawnQueue = queue;
  state.waveClockMs = 0;
  state.wavePhase = 'spawning';
  const preview = wavePreview(state);
  state.events.push({
    type: 'wave-start',
    wave: state.waveIndex + 1,
    total: totalWaves(state),
    entries: preview,
    boss: preview.some((p) => p.enemy === 'titan'),
  });
}

// ---------------------------------------------------------------------------
// 放置预览 / 建塔 / 升级 / 出售
// ---------------------------------------------------------------------------

export function towerAtCell(state: TdState, cell: number): TowerState | undefined {
  for (const t of state.towers) if (t.cell === cell) return t;
  for (const c of state.towers) if (c.cell === cell) return c;
  return undefined;
}

function enemyOnCell(state: TdState, cell: number): boolean {
  for (const e of state.enemies) {
    if (!e.alive || e.flying) continue;
    if (worldToCellIndex(e.x, e.z) === cell) return true;
  }
  return false;
}

export function previewTowerPlacement(state: TdState, col: number, row: number, type: TowerType): PlacementPreview {
  const stats = towerStats(type, 1);
  const cc = Math.floor(col);
  const rr = Math.floor(row);
  const base: PlacementPreview = {
    ok: false,
    reason: 'not_playing',
    col: cc,
    row: rr,
    cell: -1,
    cost: TOWER_DEFS[type].cost,
    range: stats.range,
    onPath: false,
  };
  if (state.phase !== 'playing') return base;
  if (cc < 0 || cc >= COLS || rr < 0 || rr >= ROWS) return { ...base, reason: 'bounds' };
  const cell = rr * COLS + cc;
  base.cell = cell;
  if (cellChar(state.map, cc, rr) !== '.') return { ...base, reason: 'terrain' };
  const activePath = getActivePath(state);
  base.onPath = activePath.includes(cell);
  if (towerAtCell(state, cell) || enemyOnCell(state, cell)) return { ...base, reason: 'occupied' };
  if (state.gold < TOWER_DEFS[type].cost) return { ...base, reason: 'gold' };
  // 试阻塞：建塔后必须仍有活路
  state.blocked[cell] = 1;
  const testFlow = makeFlow(state.map, state.blocked);
  state.blocked[cell] = 0;
  if (!testFlow.reachable) return { ...base, reason: 'would_block' };
  return { ...base, ok: true, reason: 'ok' };
}

export function buildTower(state: TdState, col: number, row: number, type: TowerType): BuildResult {
  const pv = previewTowerPlacement(state, col, row, type);
  if (!pv.ok) return { ok: false, reason: pv.reason };
  const cc = Math.floor(col);
  const rr = Math.floor(row);
  const cell = rr * COLS + cc;
  const cost = TOWER_DEFS[type].cost;
  const w = cellToWorld(cc, rr);
  state.gold -= cost;
  state.blocked[cell] = 1;
  state.flow = makeFlow(state.map, state.blocked);
  state.pathVersion += 1;
  const tower: TowerState = {
    id: state.nextId++,
    type,
    level: 1,
    col: cc,
    row: rr,
    cell,
    x: w.x,
    z: w.z,
    cooldownMs: 0,
    spent: cost,
    kills: 0,
    fireCount: 0,
    lastShotAtMs: -1,
  };
  state.towers.push(tower);
  state.towersBuilt += 1;
  state.events.push({ type: 'tower-build', towerId: tower.id, tower: type, col: cc, row: rr, x: w.x, z: w.z, cost });
  return { ok: true, tower };
}

export function upgradeTower(state: TdState, towerId: number): UpgradeResult {
  if (state.phase !== 'playing') return { ok: false, reason: 'not_playing' };
  const tower = state.towers.find((t) => t.id === towerId);
  if (!tower) return { ok: false, reason: 'not_found' };
  if (tower.level >= MAX_TOWER_LEVEL) return { ok: false, reason: 'max_level' };
  const cost = upgradeCost(tower.type, tower.level);
  if (state.gold < cost) return { ok: false, reason: 'gold' };
  state.gold -= cost;
  tower.level += 1;
  tower.spent += cost;
  state.events.push({ type: 'tower-upgrade', towerId: tower.id, tower: tower.type, col: tower.col, row: tower.row, level: tower.level, cost, x: tower.x, z: tower.z });
  return { ok: true, cost, level: tower.level };
}

export function sellTower(state: TdState, towerId: number): SellResult {
  if (state.phase !== 'playing') return { ok: false, reason: 'not_playing' };
  const idx = state.towers.findIndex((t) => t.id === towerId);
  if (idx < 0) return { ok: false, reason: 'not_found' };
  const tower = state.towers[idx];
  if (!tower) return { ok: false, reason: 'not_found' };
  const refund = sellValue(tower.spent);
  state.towers.splice(idx, 1);
  state.blocked[tower.cell] = 0;
  state.flow = makeFlow(state.map, state.blocked);
  state.pathVersion += 1;
  state.gold += refund;
  state.goldEarned += refund;
  state.events.push({ type: 'tower-sell', towerId: tower.id, tower: tower.type, col: tower.col, row: tower.row, refund, x: tower.x, z: tower.z });
  state.events.push({ type: 'gold', amount: refund, total: state.gold, reason: 'sell' });
  return { ok: true, refund };
}

/** 当前流场从出生点到终点的路径格（含两端），用于可视化路径地砖。 */
export function getActivePath(state: TdState): number[] {
  const out: number[] = [];
  let cell = cellIndex(state.map.spawnCol, state.map.spawnRow);
  const goalIdx = cellIndex(state.map.goalCol, state.map.goalRow);
  for (let guard = 0; guard < CELL_COUNT + 4; guard += 1) {
    out.push(cell);
    if (cell === goalIdx) return out;
    const dir = state.flow.nextDir[cell] ?? -1;
    if (dir < 0) return [];
    const c = indexCol(cell) + (DIR_DC[dir] ?? 0);
    const r = indexRow(cell) + (DIR_DR[dir] ?? 0);
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return [];
    cell = r * COLS + c;
  }
  return [];
}

// ---------------------------------------------------------------------------
// 敌人生成 / 伤害 / 死亡 / 漏怪
// ---------------------------------------------------------------------------

function waveScale(state: TdState): number {
  return state.hpScale * (1 + state.waveIndex * state.waveHpStep);
}

function pushGold(state: TdState, amount: number, reason: 'kill' | 'wave' | 'sell'): void {
  if (amount <= 0) return;
  state.gold += amount;
  state.goldEarned += amount;
  state.events.push({ type: 'gold', amount, total: state.gold, reason });
}

function spawnEnemy(state: TdState, type: EnemyType, opts: { x?: number; z?: number; cell?: number; hpMul?: number; rewardMul?: number; splitChild?: boolean } = {}): EnemyState {
  const def = ENEMY_DEFS[type];
  const mul = waveScale(state) * (opts.hpMul ?? 1);
  const maxHp = Math.max(1, Math.round(def.hp * mul));
  const spawnW = cellToWorld(state.map.spawnCol, state.map.spawnRow);
  const x = opts.x ?? spawnW.x;
  const z = opts.z ?? spawnW.z;
  const goalW = cellToWorld(state.map.goalCol, state.map.goalRow);
  const dx = goalW.x - x;
  const dz = goalW.z - z;
  const len = Math.hypot(dx, dz) || 1;
  const cell = opts.cell ?? worldToCellIndex(x, z);
  const enemy: EnemyState = {
    id: state.nextId++,
    type,
    hp: maxHp,
    maxHp,
    armor: def.armor,
    speed: def.speed * (state.speedScale || 1),
    reward: Math.max(1, Math.round(def.gold * (opts.rewardMul ?? 1))),
    leak: def.leak,
    flying: def.flying,
    scale: def.scale,
    x,
    z,
    dirX: dx / len,
    dirZ: dz / len,
    cell,
    slowMs: 0,
    slowFactor: 1,
    burnMs: 0,
    burnDps: 0,
    burnTickMs: 0,
    healCdMs: type === 'shaman' ? 700 : 0,
    alive: true,
    splitChild: !!opts.splitChild,
    spawnedAtMs: state.timeMs,
  };
  state.enemies.push(enemy);
  state.events.push({ type: 'enemy-spawn', enemyId: enemy.id, enemy: type, x, z, hp: enemy.hp, maxHp: enemy.maxHp, flying: enemy.flying, split: !!opts.splitChild });
  return enemy;
}

/** 在指定世界坐标生成一只敌人（测试 / 调试 / 特殊演出用，正常波次走 spawnQueue）。 */
export function spawnEnemyAt(state: TdState, type: EnemyType, x: number, z: number, opts: { hpMul?: number; rewardMul?: number; splitChild?: boolean } = {}): EnemyState {
  return spawnEnemy(state, type, { x, z, ...opts });
}

function enemyRemaining(state: TdState, e: EnemyState): number {
  if (e.flying) {
    const g = cellToWorld(state.map.goalCol, state.map.goalRow);
    return Math.hypot(g.x - e.x, g.z - e.z);
  }
  const d = state.flow.dist[e.cell] ?? -1;
  return d >= 0 ? d : 999;
}

function damageEnemy(state: TdState, enemy: EnemyState, raw: number, tower: TowerState | null, dot: boolean): { amount: number; killed: boolean } {
  if (!enemy.alive) return { amount: 0, killed: false };
  const armor = dot ? enemy.armor * 0.5 : enemy.armor;
  const amount = Math.max(1, Math.round(raw - armor));
  enemy.hp -= amount;
  const killed = enemy.hp <= 0;
  if (killed) enemy.hp = 0;
  state.events.push({
    type: 'enemy-hit',
    enemyId: enemy.id,
    enemy: enemy.type,
    x: enemy.x,
    z: enemy.z,
    amount,
    towerId: tower ? tower.id : -1,
    towerType: tower ? tower.type : 'arrow',
    killed,
  });
  if (killed) {
    enemy.alive = false;
    if (tower) tower.kills += 1;
    state.kills += 1;
    state.events.push({ type: 'enemy-die', enemyId: enemy.id, enemy: enemy.type, x: enemy.x, z: enemy.z, reward: enemy.reward });
    pushGold(state, enemy.reward, 'kill');
    if (enemy.type === 'splitter' && !enemy.splitChild) {
      for (const sign of [-1, 1] as const) {
        const cx = Math.max(-(COLS - 1) / 2, Math.min((COLS - 1) / 2, enemy.x + sign * 0.16));
        const cz = Math.max(-(ROWS - 1) / 2, Math.min((ROWS - 1) / 2, enemy.z + sign * 0.08));
        spawnEnemy(state, 'slime', { x: cx, z: cz, hpMul: 0.4, rewardMul: 0.5, splitChild: true });
      }
    }
  }
  return { amount, killed };
}

function leakEnemy(state: TdState, enemy: EnemyState): void {
  if (!enemy.alive) return;
  enemy.alive = false;
  const leak = enemy.leak;
  state.lives = Math.max(0, state.lives - leak);
  state.events.push({ type: 'enemy-leak', enemyId: enemy.id, enemy: enemy.type, leak, lives: state.lives });
  state.events.push({ type: 'life-lost', lives: state.lives, leak });
  if (state.lives <= 0) finalize(state, false, 'defeat');
}

export function finishTd(state: TdState, reason: 'quit' | 'victory' | 'defeat'): TdResult {
  if (state.phase === 'victory' || state.phase === 'defeat') {
    if (state.result) return state.result;
  }
  finalize(state, reason === 'victory', reason);
  return state.result ?? buildResult(state, reason === 'victory', reason);
}

function buildResult(state: TdState, won: boolean, reason: 'victory' | 'defeat' | 'quit'): TdResult {
  let stars: number;
  if (state.mode === 'endless') {
    stars = state.wavesCleared >= 18 ? 3 : state.wavesCleared >= 8 ? 2 : 1;
  } else {
    stars = state.lives >= state.maxLives * 0.9 ? 3 : state.lives >= state.maxLives * 0.5 ? 2 : 1;
  }
  if (!won && reason !== 'quit') stars = Math.min(stars, 1);
  const score = state.kills * 20 + state.wavesCleared * 150 + state.lives * 50 + (won ? 500 : 0);
  return {
    mode: state.mode,
    levelId: state.levelId,
    theme: state.theme,
    won,
    reason,
    score,
    stars,
    wavesCleared: state.wavesCleared,
    kills: state.kills,
    lives: state.lives,
    maxLives: state.maxLives,
    timeMs: Math.round(state.timeMs),
    goldEarned: state.goldEarned,
    towersBuilt: state.towersBuilt,
  };
}

function finalize(state: TdState, won: boolean, reason: 'victory' | 'defeat' | 'quit'): void {
  if (state.phase !== 'playing') return;
  state.phase = won ? 'victory' : 'defeat';
  const result = buildResult(state, won, reason);
  state.result = result;
  if (won) state.events.push({ type: 'victory', result });
  else state.events.push({ type: 'defeat', result });
}

// ---------------------------------------------------------------------------
// 塔开火
// ---------------------------------------------------------------------------

function selectPrimary(state: TdState, tower: TowerState, range: number): EnemyState | null {
  let best: EnemyState | null = null;
  let bestRem = Infinity;
  for (const e of state.enemies) {
    if (!e.alive) continue;
    if (Math.hypot(e.x - tower.x, e.z - tower.z) > range) continue;
    const rem = enemyRemaining(state, e);
    if (rem < bestRem - 1e-6 || (Math.abs(rem - bestRem) <= 1e-6 && best && e.id < best.id)) {
      best = e;
      bestRem = rem;
    }
  }
  return best;
}

function fireTower(state: TdState, tower: TowerState, stats: TowerStats): boolean {
  const type = tower.type;
  if (type === 'flame') {
    const victims: EnemyState[] = [];
    for (const e of state.enemies) {
      if (!e.alive) continue;
      if (Math.hypot(e.x - tower.x, e.z - tower.z) <= stats.range) victims.push(e);
    }
    if (!victims.length) return false;
    const hits: TdHitInfo[] = [];
    for (const e of victims) {
      const res = damageEnemy(state, e, stats.damage, tower, false);
      hits.push({ enemyId: e.id, x: e.x, z: e.z, amount: res.amount, killed: res.killed });
      if (e.alive) {
        e.burnMs = Math.max(e.burnMs, stats.burnMs);
        e.burnDps = Math.max(e.burnMs > 0 ? e.burnDps : 0, stats.burnDps);
        if (e.burnTickMs <= 0) e.burnTickMs = 500;
      }
    }
    state.events.push({ type: 'tower-fire', towerId: tower.id, tower: tower.type, level: tower.level, x: tower.x, z: tower.z, fx: 'flame', hits });
    return true;
  }

  const primary = selectPrimary(state, tower, stats.range);
  if (!primary) return false;
  const hits: TdHitInfo[] = [];

  if (type === 'arrow') {
    const res = damageEnemy(state, primary, stats.damage, tower, false);
    hits.push({ enemyId: primary.id, x: primary.x, z: primary.z, amount: res.amount, killed: res.killed });
  } else if (type === 'cannon') {
    const px = primary.x;
    const pz = primary.z;
    const victims: EnemyState[] = [primary];
    for (const e of state.enemies) {
      if (!e.alive || e.id === primary.id) continue;
      if (Math.hypot(e.x - px, e.z - pz) <= stats.splash) victims.push(e);
    }
    for (const e of victims) {
      const raw = e.id === primary.id ? stats.damage : stats.damage * 0.6;
      const res = damageEnemy(state, e, raw, tower, false);
      hits.push({ enemyId: e.id, x: e.x, z: e.z, amount: res.amount, killed: res.killed });
    }
  } else if (type === 'frost') {
    const px = primary.x;
    const pz = primary.z;
    const victims: EnemyState[] = [primary];
    for (const e of state.enemies) {
      if (!e.alive || e.id === primary.id) continue;
      if (Math.hypot(e.x - px, e.z - pz) <= stats.splash) victims.push(e);
    }
    for (const e of victims) {
      const res = damageEnemy(state, e, stats.damage, tower, false);
      hits.push({ enemyId: e.id, x: e.x, z: e.z, amount: res.amount, killed: res.killed });
      if (e.alive) {
        e.slowFactor = e.slowMs > 0 ? Math.min(e.slowFactor, stats.slowFactor) : stats.slowFactor;
        e.slowMs = Math.max(e.slowMs, stats.slowMs);
      }
    }
  } else if (type === 'tesla') {
    const chainVictims: EnemyState[] = [primary];
    let last = primary;
    for (let i = 1; i < stats.chain; i += 1) {
      let next: EnemyState | null = null;
      let bestD = Infinity;
      for (const e of state.enemies) {
        if (!e.alive || chainVictims.includes(e)) continue;
        const d = Math.hypot(e.x - last.x, e.z - last.z);
        if (d > stats.chainRange) continue;
        if (d < bestD - 1e-6 || (Math.abs(d - bestD) <= 1e-6 && next && e.id < next.id)) {
          next = e;
          bestD = d;
        }
      }
      if (!next) break;
      chainVictims.push(next);
      last = next;
    }
    for (let i = 0; i < chainVictims.length; i += 1) {
      const e = chainVictims[i];
      if (!e) continue;
      const raw = stats.damage * Math.pow(stats.chainFalloff, i);
      const res = damageEnemy(state, e, raw, tower, false);
      hits.push({ enemyId: e.id, x: e.x, z: e.z, amount: res.amount, killed: res.killed });
    }
  }

  if (hits.length) {
    state.events.push({ type: 'tower-fire', towerId: tower.id, tower: tower.type, level: tower.level, x: tower.x, z: tower.z, fx: TOWER_DEFS[tower.type].fx, hits });
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// 每帧推进
// ---------------------------------------------------------------------------

function spawnDue(state: TdState): void {
  while (state.spawnQueue.length > 0) {
    const next = state.spawnQueue[0];
    if (!next || next.atMs > state.waveClockMs) break;
    state.spawnQueue.shift();
    spawnEnemy(state, next.enemy);
  }
  if (state.spawnQueue.length === 0 && state.wavePhase === 'spawning') state.wavePhase = 'clearing';
}

function updateTowers(state: TdState, dt: number): void {
  for (const tower of state.towers) {
    if (state.phase !== 'playing') return;
    tower.cooldownMs -= dt;
    if (tower.cooldownMs > 0) continue;
    const stats = towerStats(tower.type, tower.level);
    if (!state.enemies.some((e) => e.alive)) {
      tower.cooldownMs = 0;
      continue;
    }
    const fired = fireTower(state, tower, stats);
    if (fired) {
      tower.fireCount += 1;
      tower.lastShotAtMs = state.timeMs;
      tower.cooldownMs = Math.max(0, tower.cooldownMs) + stats.fireMs;
    } else {
      tower.cooldownMs = 0;
    }
  }
}

function updateEnemies(state: TdState, dtMs: number): void {
  const dt = dtMs / 1000;
  const goalW = cellToWorld(state.map.goalCol, state.map.goalRow);
  const goalIdx = cellIndex(state.map.goalCol, state.map.goalRow);
  const count = state.enemies.length;
  for (let i = 0; i < count; i += 1) {
    if (state.phase !== 'playing') return;
    const e = state.enemies[i];
    if (!e || !e.alive) continue;

    // 状态：减速 / 灼烧
    if (e.slowMs > 0) {
      e.slowMs -= dtMs;
      if (e.slowMs <= 0) {
        e.slowMs = 0;
        e.slowFactor = 1;
      }
    }
    if (e.burnMs > 0) {
      e.burnMs -= dtMs;
      e.burnTickMs -= dtMs;
      if (e.burnTickMs <= 0) {
        e.burnTickMs += 500;
        damageEnemy(state, e, e.burnDps * 0.5, null, true);
        if (!e.alive) continue;
      }
      if (e.burnMs <= 0) {
        e.burnMs = 0;
        e.burnDps = 0;
        e.burnTickMs = 0;
      }
    }

    // 萨满治疗
    if (e.type === 'shaman') {
      e.healCdMs -= dtMs;
      if (e.healCdMs <= 0) {
        e.healCdMs = 1800;
        const radius = 2.0;
        const amount = Math.round((10 + state.waveIndex * 1.2) * state.hpScale);
        const healed: number[] = [];
        for (const ally of state.enemies) {
          if (!ally.alive || ally.flying) continue;
          if (Math.hypot(ally.x - e.x, ally.z - e.z) > radius) continue;
          if (ally.hp >= ally.maxHp) continue;
          ally.hp = Math.min(ally.maxHp, ally.hp + amount);
          healed.push(ally.id);
        }
        if (healed.length) state.events.push({ type: 'enemy-heal', enemyId: e.id, x: e.x, z: e.z, radius, targets: healed });
      }
    }

    const slow = e.slowMs > 0 ? e.slowFactor : 1;
    const step = e.speed * slow * dt;
    if (step <= 0) continue;

    if (e.flying) {
      const dx = goalW.x - e.x;
      const dz = goalW.z - e.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= step + 1e-6) {
        e.x = goalW.x;
        e.z = goalW.z;
        leakEnemy(state, e);
        continue;
      }
      e.dirX = dx / dist;
      e.dirZ = dz / dist;
      e.x += e.dirX * step;
      e.z += e.dirZ * step;
      e.cell = worldToCellIndex(e.x, e.z);
      continue;
    }

    // 地面：沿 BFS 流场逐格中心前进
    let cell = worldToCellIndex(e.x, e.z);
    e.cell = cell;
    if (cell === goalIdx) {
      leakEnemy(state, e);
      continue;
    }
    let dir = state.flow.nextDir[cell] ?? -1;
    if (dir < 0) {
      // 流场失效保护：重算一次；仍不可达则该怪视为漏过
      state.flow = makeFlow(state.map, state.blocked);
      state.pathVersion += 1;
      dir = state.flow.nextDir[cell] ?? -1;
      if (dir < 0) {
        leakEnemy(state, e);
        continue;
      }
    }
    const nc = indexCol(cell) + (DIR_DC[dir] ?? 0);
    const nr = indexRow(cell) + (DIR_DR[dir] ?? 0);
    const tw = cellToWorld(nc, nr);
    const dx = tw.x - e.x;
    const dz = tw.z - e.z;
    const d = Math.hypot(dx, dz);
    if (d <= step + 1e-6) {
      e.x = tw.x;
      e.z = tw.z;
      e.dirX = d > 1e-6 ? dx / d : e.dirX;
      e.dirZ = d > 1e-6 ? dz / d : e.dirZ;
      const nextCell = nr * COLS + nc;
      e.cell = nextCell;
      if (nextCell === goalIdx) {
        leakEnemy(state, e);
        continue;
      }
      // 剩余位移继续沿新的方向走一小段，避免高速怪“卡步”
      const rem = step - d;
      if (rem > 1e-6) {
        const nd = state.flow.nextDir[nextCell] ?? -1;
        if (nd >= 0) {
          const nc2 = indexCol(nextCell) + (DIR_DC[nd] ?? 0);
          const nr2 = indexRow(nextCell) + (DIR_DR[nd] ?? 0);
          const tw2 = cellToWorld(nc2, nr2);
          const dx2 = tw2.x - tw.x;
          const dz2 = tw2.z - tw.z;
          const d2 = Math.hypot(dx2, dz2) || 1;
          const use = Math.min(rem, d2);
          e.dirX = dx2 / d2;
          e.dirZ = dz2 / d2;
          e.x = tw.x + e.dirX * use;
          e.z = tw.z + e.dirZ * use;
          e.cell = worldToCellIndex(e.x, e.z);
        }
      }
    } else {
      e.dirX = dx / d;
      e.dirZ = dz / d;
      e.x += e.dirX * step;
      e.z += e.dirZ * step;
      e.cell = worldToCellIndex(e.x, e.z);
    }
  }
}

function cleanupDead(state: TdState): void {
  if (state.enemies.some((e) => !e.alive)) state.enemies = state.enemies.filter((e) => e.alive);
}

function checkWaveClear(state: TdState): void {
  if (state.phase !== 'playing') return;
  if (state.wavePhase === 'prep') return;
  if (state.spawnQueue.length > 0) return;
  if (state.enemies.some((e) => e.alive)) return;
  const clearedNumber = state.waveIndex + 1;
  const bonus = 30 + 5 * state.waveIndex;
  state.wavesCleared += 1;
  state.events.push({ type: 'wave-clear', wave: clearedNumber, bonus, wavesCleared: state.wavesCleared });
  pushGold(state, bonus, 'wave');
  state.waveIndex += 1;
  const limit = state.endless ? ENDLESS_MAX_WAVES : state.waves.length;
  if (state.waveIndex >= limit) {
    finalize(state, true, 'victory');
    return;
  }
  state.wavePhase = 'prep';
  state.prepMs = WAVE_NEXT_PREP_MS;
  state.waveClockMs = 0;
}

/** 推进模拟 dtMs 毫秒（确定性；UI 暂停时不要调用）。 */
export function stepTd(state: TdState, dtMs: number): void {
  if (state.phase !== 'playing') return;
  const dt = Math.max(0, Number.isFinite(dtMs) ? dtMs : 0);
  if (dt <= 0) return;
  state.timeMs += dt;

  if (state.wavePhase === 'prep') {
    state.prepMs -= dt;
    if (state.prepMs <= 0) {
      startWave(state);
    }
  }
  if (state.phase !== 'playing') return;
  if (state.wavePhase === 'prep') return;

  state.waveClockMs += dt;
  spawnDue(state);
  updateTowers(state, dt);
  if (state.phase !== 'playing') return;
  updateEnemies(state, dt);
  if (state.phase !== 'playing') return;
  cleanupDead(state);
  checkWaveClear(state);
}

// ---------------------------------------------------------------------------
// 自动演示（测试 / 截图 / PWA 离线通关共用；确定性贪心策略）
// ---------------------------------------------------------------------------

const BUILD_POWER: Readonly<Record<TowerType, number>> = { arrow: 33, cannon: 30, frost: 24, tesla: 52, flame: 29 };

/** 贪心推荐建塔位置（不阻塞当前路径、覆盖尽量多路径格、单位金币效率高）。 */
export function suggestBuild(state: TdState): SuggestedBuild | null {
  if (state.phase !== 'playing') return null;
  const path = getActivePath(state);
  if (!path.length) return null;
  const onPath = new Set<number>(path);
  let best: SuggestedBuild | null = null;
  for (const type of TOWER_TYPES) {
    const def = TOWER_DEFS[type];
    if (state.gold < def.cost) continue;
    const stats = towerStats(type, 1);
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        if (cellChar(state.map, c, r) !== '.') continue;
        const cell = r * COLS + c;
        if (onPath.has(cell) || state.blocked[cell] === 1) continue;
        if (towerAtCell(state, cell) || enemyOnCell(state, cell)) continue;
        const w = cellToWorld(c, r);
        let coverage = 0;
        for (const pc of path) {
          const pw = cellToWorld(indexCol(pc), indexRow(pc));
          if (Math.hypot(pw.x - w.x, pw.z - w.z) <= stats.range) coverage += 1;
        }
        if (coverage <= 0) continue;
        let power = BUILD_POWER[type];
        if ((type === 'cannon' || type === 'flame') && coverage >= 4) power *= 1.25;
        const score = ((coverage * power) / def.cost) * 10 + (type === 'arrow' ? 0.01 : 0);
        if (!best || score > best.score + 1e-9) {
          best = { col: c, row: r, towerType: type, score, coverage };
        }
      }
    }
  }
  return best;
}

export function suggestUpgrade(state: TdState): { towerId: number; score: number } | null {
  if (state.phase !== 'playing') return null;
  let best: { towerId: number; score: number } | null = null;
  for (const t of state.towers) {
    if (t.level >= MAX_TOWER_LEVEL) continue;
    const cost = upgradeCost(t.type, t.level);
    if (state.gold < cost) continue;
    const score = t.kills * 2 + t.level * 7 - t.id * 0.01 + BUILD_POWER[t.type] * 0.1;
    if (!best || score > best.score + 1e-9) best = { towerId: t.id, score };
  }
  return best;
}

export function suggestAction(state: TdState): SuggestedAction | null {
  if (state.phase !== 'playing') return null;
  const build = suggestBuild(state);
  const upgrade = suggestUpgrade(state);
  const maxBuildings = 6 + Math.min(2, Math.floor(state.wavesCleared / 4));
  if (build && state.towers.length < maxBuildings) {
    return { kind: 'build', col: build.col, row: build.row, towerType: build.towerType, score: build.score };
  }
  if (upgrade) return { kind: 'upgrade', towerId: upgrade.towerId, score: upgrade.score };
  if (build) return { kind: 'build', col: build.col, row: build.row, towerType: build.towerType, score: build.score };
  return null;
}

/** 自动执行一次决策（建塔或升级）。 */
export function autoDecide(state: TdState): SuggestedAction | null {
  const action = suggestAction(state);
  if (!action) return null;
  if (action.kind === 'build' && action.towerType && action.col !== undefined && action.row !== undefined) {
    const res = buildTower(state, action.col, action.row, action.towerType);
    if (res.ok) return action;
    const up = suggestUpgrade(state);
    if (up) {
      upgradeTower(state, up.towerId);
      return { kind: 'upgrade', towerId: up.towerId, score: up.score };
    }
    return null;
  }
  if (action.kind === 'upgrade' && action.towerId !== undefined) {
    const res = upgradeTower(state, action.towerId);
    if (res.ok) return action;
    const build = suggestBuild(state);
    if (build) {
      const r2 = buildTower(state, build.col, build.row, build.towerType);
      if (r2.ok) return { kind: 'build', col: build.col, row: build.row, towerType: build.towerType, score: build.score };
    }
  }
  return null;
}

export interface AutoPlayResult {
  steps: number;
  elapsedMs: number;
  phase: TdState['phase'];
  result: TdResult | null;
}

/** 同步快进整局（最多 maxMs 模拟时间），每 400ms 模拟时间做一次建塔/升级决策。 */
export function autoPlay(state: TdState, maxMs = 900000, stepMs = 50): AutoPlayResult {
  let elapsed = 0;
  let seq = Math.floor(state.timeMs / 400) - 1;
  while (state.phase === 'playing' && elapsed < maxMs) {
    const nextSeq = Math.floor((state.timeMs + 1) / 400);
    if (nextSeq !== seq) {
      seq = nextSeq;
      state.autoSeq += 1;
      autoDecide(state);
    }
    stepTd(state, stepMs);
    elapsed += stepMs;
  }
  return { steps: Math.round(elapsed / stepMs), elapsedMs: elapsed, phase: state.phase, result: state.result };
}

/** 返回当前状态摘要（调试 / 验收脚本用）。 */
export function tdSummary(state: TdState): Record<string, unknown> {
  return {
    phase: state.phase,
    mode: state.mode,
    levelId: state.levelId,
    theme: state.theme,
    lives: state.lives,
    maxLives: state.maxLives,
    gold: state.gold,
    kills: state.kills,
    wavesCleared: state.wavesCleared,
    waveIndex: state.waveIndex,
    wavesTotal: totalWaves(state),
    wavePhase: state.wavePhase,
    prepMs: Math.round(state.prepMs),
    enemies: state.enemies.filter((e) => e.alive).length,
    towers: state.towers.length,
    towerLevels: state.towers.map((t) => ({ id: t.id, type: t.type, level: t.level, col: t.col, row: t.row })),
    timeMs: Math.round(state.timeMs),
    pathVersion: state.pathVersion,
    result: state.result,
  };
}

// 常量再导出，方便外部不依赖 levels.ts 内部细节
export { LEVEL_IDS, LEVELS, MAPS, TOWER_DEFS, ENEMY_DEFS, TOWER_TYPES, cellChar, cellIndex, indexCol, indexRow, hashString, getDailySetup, makeEndlessWave, upgradeCost, sellValue, towerStats };
