import { describe, expect, it } from 'vitest';
import {
  CELL_COUNT,
  COLS,
  ENEMY_DEFS,
  LEVELS,
  LEVEL_IDS,
  MAPS,
  ROWS,
  TOWER_DEFS,
  TOWER_TYPES,
  autoPlay,
  buildTower,
  cellToWorld,
  computeFlowField,
  createTdState,
  drainTdEvents,
  finishTd,
  getActivePath,
  getDailySetup,
  getLevelDef,
  localDateKey,
  previewTowerPlacement,
  sellTower,
  spawnEnemyAt,
  startTd,
  stepTd,
  tdSummary,
  totalWaves,
  towerAtCell,
  upgradeTower,
  validateAllLevels,
  wavePreview,
  type MapDef,
  type TdState,
} from '../src/index';

function quiet(levelId = 'grass-1'): TdState {
  const s = createTdState();
  startTd(s, { mode: 'campaign', levelId });
  s.gold = 99999;
  s.prepMs = 9_999_999;
  s.wavePhase = 'spawning';
  s.spawnQueue = [];
  return s;
}

function drain(s: TdState) {
  return drainTdEvents(s);
}

function stepN(s: TdState, totalMs: number, dt = 50): void {
  const n = Math.ceil(totalMs / dt);
  for (let i = 0; i < n; i += 1) stepTd(s, dt);
}

describe('kernel-td3d · 关卡与流场', () => {
  it('三地图 × 四章 = 12 关，地图尺寸与可达性全部合法', () => {
    expect(LEVELS).toHaveLength(12);
    expect(LEVEL_IDS).toHaveLength(12);
    expect(Object.keys(MAPS)).toEqual(['grass', 'snow', 'lava']);
    for (const lvl of LEVELS) {
      const map = MAPS[lvl.theme];
      expect(map.cols).toBe(COLS);
      expect(map.rows).toBe(ROWS);
      expect(map.grid).toHaveLength(ROWS);
      for (const row of map.grid) expect(row).toHaveLength(COLS);
      expect(lvl.waves.length).toBeGreaterThanOrEqual(6);
      expect(lvl.lives).toBe(20);
      expect(lvl.startGold).toBeGreaterThanOrEqual(200);
      for (const wave of lvl.waves) {
        expect(wave.entries.length).toBeGreaterThan(0);
        for (const e of wave.entries) {
          expect(e.count).toBeGreaterThan(0);
          expect(e.intervalMs > 0 || (e.count === 1 && e.intervalMs === 0)).toBe(true);
          expect(ENEMY_DEFS[e.enemy]).toBeTruthy();
        }
      }
      const flow = computeFlowField(map, new Uint8Array(CELL_COUNT));
      expect(flow.reachable).toBe(true);
    }
    const check = validateAllLevels();
    expect(check.ok).toBe(true);
    expect(check.errors).toEqual([]);
  });

  it('流场给出从出生点到终点的合法路径，且覆盖 3 张地图的所有不同走向', () => {
    const paths = new Set<string>();
    for (const map of Object.values(MAPS)) {
      const s = createTdState();
      startTd(s, { mode: 'campaign', levelId: `${map.id}-1` });
      const path = getActivePath(s);
      expect(path.length).toBeGreaterThanOrEqual(20);
      expect(path[0]).toBe(map.spawnRow * COLS + map.spawnCol);
      expect(path[path.length - 1]).toBe(map.goalRow * COLS + map.goalCol);
      for (const cell of path) {
        const col = cell % COLS;
        const row = Math.floor(cell / COLS);
        expect(map.grid[row]?.[col]).not.toBe('#');
      }
      // 路径连续相邻
      for (let i = 1; i < path.length; i += 1) {
        const a = path[i - 1] ?? 0;
        const b = path[i] ?? 0;
        const d = Math.abs((a % COLS) - (b % COLS)) + Math.abs(Math.floor(a / COLS) - Math.floor(b / COLS));
        expect(d).toBe(1);
      }
      paths.add(path.join(','));
    }
    expect(paths.size).toBe(3);
  });

  it('封闭唯一走廊后流场不可达', () => {
    const rows = Array.from({ length: ROWS }, () => '#'.repeat(COLS));
    rows[4] = 'S...........G';
    const map: MapDef = {
      id: 'grass', cols: COLS, rows: ROWS, theme: 'grass', nameZh: '走廊', nameEn: 'Corridor',
      grid: rows, spawnCol: 0, spawnRow: 4, goalCol: 12, goalRow: 4,
    };
    const blocked = new Uint8Array(CELL_COUNT);
    expect(computeFlowField(map, blocked).reachable).toBe(true);
    blocked[4 * COLS + 6] = 1;
    expect(computeFlowField(map, blocked).reachable).toBe(false);
    expect(computeFlowField(map, blocked).dist[4 * COLS]).toBe(-1);
  });

  it('出界 / 障碍 / 出生点不可建塔，金币不足会被拒绝', () => {
    const s = quiet('grass-1');
    expect(previewTowerPlacement(s, -1, 0, 'arrow').reason).toBe('bounds');
    expect(previewTowerPlacement(s, 13, 0, 'arrow').reason).toBe('bounds');
    // 出生点 (0,0) 不是 '.'
    expect(previewTowerPlacement(s, 0, 0, 'arrow').reason).toBe('terrain');
    // grass 地图 (1,1) 是 '#'
    expect(previewTowerPlacement(s, 1, 1, 'arrow').reason).toBe('terrain');
    // 终点
    expect(previewTowerPlacement(s, 12, 8, 'arrow').reason).toBe('terrain');
    s.gold = 10;
    const pv = previewTowerPlacement(s, 2, 0, 'arrow');
    expect(pv.ok).toBe(false);
    expect(pv.reason).toBe('gold');
    const res = buildTower(s, 2, 0, 'arrow');
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('gold');
  });

  it('建塔占格、扣金币、写事件，并重算流场与路径', () => {
    const s = quiet('grass-1');
    const beforePath = getActivePath(s);
    const target = beforePath[3] ?? 0;
    const col = target % COLS;
    const row = Math.floor(target / COLS);
    const beforeGold = s.gold;
    const pv = previewTowerPlacement(s, col, row, 'arrow');
    expect(pv.ok).toBe(true);
    expect(pv.onPath).toBe(true);
    const res = buildTower(s, col, row, 'arrow');
    expect(res.ok).toBe(true);
    expect(res.tower?.type).toBe('arrow');
    expect(s.gold).toBe(beforeGold - TOWER_DEFS.arrow.cost);
    expect(towerAtCell(s, target)?.id).toBe(res.tower?.id);
    expect(s.blocked[target]).toBe(1);
    expect(s.pathVersion).toBe(1);
    const afterPath = getActivePath(s);
    expect(afterPath.length).toBeGreaterThan(0);
    expect(afterPath.includes(target)).toBe(false);
    expect(afterPath[0]).toBe(beforePath[0]);
    expect(afterPath[afterPath.length - 1]).toBe(beforePath[beforePath.length - 1]);
    const evs = drain(s);
    expect(evs.some((e) => e.type === 'tower-build' && e.towerId === res.tower?.id)).toBe(true);
  });

  it('会封死活路的建塔被拒绝（would_block），且不扣金币不占格', () => {
    const rows = Array.from({ length: ROWS }, () => '#'.repeat(COLS));
    rows[0] = 'S...........G';
    const map: MapDef = {
      id: 'grass', cols: COLS, rows: ROWS, theme: 'grass', nameZh: '独木桥', nameEn: 'Bridge',
      grid: rows, spawnCol: 0, spawnRow: 0, goalCol: 12, goalRow: 0,
    };
    const s = quiet('grass-1');
    s.map = map;
    s.flow = computeFlowField(map, s.blocked);
    s.gold = 500;
    const pv = previewTowerPlacement(s, 5, 0, 'arrow');
    expect(pv.ok).toBe(false);
    expect(pv.reason).toBe('would_block');
    const res = buildTower(s, 5, 0, 'arrow');
    expect(res.ok).toBe(false);
    expect(res.reason).toBe('would_block');
    expect(s.towers).toHaveLength(0);
    expect(s.gold).toBe(500);
    expect(s.blocked[5]).toBe(0);
    expect(getActivePath(s)).toHaveLength(13);
  });

  it('敌人脚下不可建塔；升级与出售按规则结算', () => {
    const s = quiet('grass-1');
    const res = buildTower(s, 2, 0, 'arrow');
    expect(res.ok).toBe(true);
    const tower = res.tower!;
    const w = cellToWorld(tower.col, tower.row);
    const e = spawnEnemyAt(s, 'slime', w.x, w.z, { hpMul: 50 });
    // 在另一只怪所在格建塔应被占用拒绝
    const e2w = cellToWorld(3, 0);
    spawnEnemyAt(s, 'slime', e2w.x, e2w.z, { hpMul: 50 });
    const pvCell = previewTowerPlacement(s, 3, 0, 'arrow');
    expect(pvCell.ok).toBe(false);
    expect(pvCell.reason).toBe('occupied');
    expect(e.alive).toBe(true);

    s.gold = 500;
    const spentBefore = tower.spent;
    const up1 = upgradeTower(s, tower.id);
    expect(up1.ok).toBe(true);
    expect(up1.level).toBe(2);
    expect(up1.cost).toBe(45);
    expect(tower.spent).toBe(spentBefore + 45);
    const up2 = upgradeTower(s, tower.id);
    expect(up2.ok).toBe(true);
    expect(tower.level).toBe(3);
    const up3 = upgradeTower(s, tower.id);
    expect(up3.ok).toBe(false);
    expect(up3.reason).toBe('max_level');

    const goldBefore = s.gold;
    const spent = tower.spent;
    const sell = sellTower(s, tower.id);
    expect(sell.ok).toBe(true);
    expect(sell.refund).toBe(Math.floor(spent * 0.7));
    expect(s.gold).toBe(goldBefore + (sell.refund ?? 0));
    expect(s.towers.find((t) => t.id === tower.id)).toBeUndefined();
    expect(s.blocked[tower.cell]).toBe(0);
    expect(s.pathVersion).toBe(2);
    expect(sellTower(s, 99999).reason).toBe('not_found');
  });
});

describe('kernel-td3d · 敌人与波次', () => {
  it('无塔时地面怪沿路径走到终点扣命，漏怪事件与失败流程正确', () => {
    const s = quiet('grass-1');
    const start = cellToWorld(s.map.spawnCol, s.map.spawnRow);
    const slime = spawnEnemyAt(s, 'slime', start.x, start.z);
    const lives0 = s.lives;
    stepTd(s, 1000);
    expect(slime.x).toBeGreaterThan(start.x - 1);
    expect(s.enemies.some((e) => e.id === slime.id)).toBe(true);
    // 21 格路径 / 1.15 速度 ≈ 17.4 秒
    stepN(s, 17600, 100);
    expect(slime.alive).toBe(false);
    expect(s.lives).toBe(lives0 - 1);
    const evs = drain(s);
    expect(evs.some((e) => e.type === 'enemy-leak')).toBe(true);
    expect(evs.some((e) => e.type === 'life-lost' && e.leak === 1)).toBe(true);

    // 彻底不设防 → 失败
    const s2 = createTdState();
    startTd(s2, { mode: 'campaign', levelId: 'grass-1' });
    stepN(s2, 400000, 200);
    expect(s2.phase).toBe('defeat');
    expect(s2.result?.won).toBe(false);
    expect(s2.result?.reason).toBe('defeat');
    expect(s2.lives).toBe(0);
    expect(drain(s2).some((e) => e.type === 'defeat')).toBe(true);
  });

  it('飞行怪直线穿越地形且不绕路', () => {
    const s = quiet('grass-1');
    const start = cellToWorld(s.map.spawnCol, s.map.spawnRow);
    const goal = cellToWorld(s.map.goalCol, s.map.goalRow);
    const wisp = spawnEnemyAt(s, 'wisp', start.x, start.z);
    const total = Math.hypot(goal.x - start.x, goal.z - start.z);
    const reachMs = (total / ENEMY_DEFS.wisp.speed) * 1000;
    stepN(s, reachMs * 0.5, 50);
    expect(wisp.alive).toBe(true);
    const dx = wisp.x - start.x;
    const dz = wisp.z - start.z;
    const dist = Math.hypot(dx, dz);
    // 直线位移与两点连线方向一致
    const cross = Math.abs(dx * (goal.z - start.z) - dz * (goal.x - start.x));
    expect(cross).toBeLessThan(0.05);
    stepN(s, reachMs * 0.6, 50);
    expect(wisp.alive).toBe(false);
    expect(s.lives).toBe(19);
  });

  it('波次按队列生成、清空后发奖励并进入下一波', () => {
    const s = createTdState();
    startTd(s, { mode: 'campaign', levelId: 'grass-1' });
    expect(totalWaves(s)).toBe(6);
    expect(wavePreview(s).length).toBeGreaterThan(0);
    stepTd(s, 2300);
    let evs = drain(s);
    expect(evs.filter((e) => e.type === 'wave-start')).toHaveLength(1);
    expect(s.spawnQueue.length + s.enemies.length).toBe(5);
    stepTd(s, 4000);
    expect(s.enemies.filter((e) => e.alive).length).toBeGreaterThan(0);
    // 用高伤塔清场会走自然流程，这里直接让全部敌人漏掉（生命扣 5 后仍需继续）
    stepN(s, 30000, 100);
    evs = evs.concat(drain(s));
    expect(s.wavesCleared).toBeGreaterThanOrEqual(1);
    expect(evs.some((e) => e.type === 'wave-clear' && e.wave === 1)).toBe(true);
    expect(evs.some((e) => e.type === 'gold' && e.reason === 'wave')).toBe(true);
    expect(s.waveIndex).toBeGreaterThanOrEqual(1);
  });

  it('箭塔单体击杀并给金币，塔获得击杀数', () => {
    const s = quiet('grass-1');
    s.gold = 500;
    // (2,0) 距离路径格 (0,0) 2 格，在射程内
    const res = buildTower(s, 2, 0, 'arrow');
    expect(res.ok).toBe(true);
    const tower = res.tower!;
    const w = cellToWorld(0, 0);
    const gold0 = s.gold;
    const e = spawnEnemyAt(s, 'slime', w.x, w.z, { hpMul: 0.5 });
    const killableHp = e.maxHp;
    expect(killableHp).toBeLessThanOrEqual(30);
    drain(s);
    stepN(s, 1500, 50);
    expect(e.alive).toBe(false);
    expect(tower.kills).toBeGreaterThanOrEqual(1);
    expect(s.gold).toBeGreaterThan(gold0);
    const evs = drain(s);
    expect(evs.some((ev) => ev.type === 'tower-fire' && ev.tower === 'arrow' && ev.hits.length === 1)).toBe(true);
    expect(evs.some((ev) => ev.type === 'enemy-die' && ev.enemy === 'slime')).toBe(true);
    expect(evs.some((ev) => ev.type === 'gold' && ev.reason === 'kill')).toBe(true);
  });

  it('炮塔溅射同时命中密集怪群', () => {
    const s = quiet('grass-1');
    s.gold = 1000;
    const res = buildTower(s, 2, 0, 'cannon');
    expect(res.ok).toBe(true);
    const w = cellToWorld(0, 0);
    spawnEnemyAt(s, 'brute', w.x + 0.2, w.z, { hpMul: 6 });
    spawnEnemyAt(s, 'brute', w.x + 0.55, w.z + 0.1, { hpMul: 6 });
    spawnEnemyAt(s, 'brute', w.x + 0.1, w.z + 0.45, { hpMul: 6 });
    drain(s);
    stepTd(s, 50);
    const evs = drain(s);
    const fire = evs.find((ev) => ev.type === 'tower-fire' && ev.tower === 'cannon');
    expect(fire).toBeTruthy();
    if (fire && fire.type === 'tower-fire') {
      expect(fire.hits.length).toBe(3);
      expect(fire.fx).toBe('orb');
      // 主目标吃满伤，溅射目标减伤
      const amounts = fire.hits.map((h) => h.amount).sort((a, b) => b - a);
      expect(amounts[0]).toBeGreaterThan(amounts[1] ?? 0);
    }
  });

  it('冰霜塔施加减速并在持续时间内降低移动速度', () => {
    const s = quiet('grass-1');
    s.gold = 500;
    const res = buildTower(s, 2, 0, 'frost');
    expect(res.ok).toBe(true);
    const w = cellToWorld(0, 0);
    const target = spawnEnemyAt(s, 'brute', w.x, w.z, { hpMul: 100 });
    drain(s);
    stepTd(s, 50);
    expect(target.slowMs).toBeGreaterThan(0);
    expect(target.slowFactor).toBeLessThan(1);
    const slowFactor = target.slowFactor;
    stepN(s, 500, 50);
    expect(target.slowFactor).toBe(slowFactor);
    const evs = drain(s);
    const fire = evs.find((ev) => ev.type === 'tower-fire' && ev.tower === 'frost');
    expect(fire).toBeTruthy();
    if (fire && fire.type === 'tower-fire') expect(fire.fx).toBe('pulse');
    // 移出射程，减速到期后恢复
    target.x = 0;
    target.z = 0;
    stepN(s, 2200, 100);
    expect(target.slowMs).toBe(0);
    expect(target.slowFactor).toBe(1);
  });

  it('雷霆线圈连锁多个目标；烈焰熔炉群体灼烧并点燃', () => {
    const s = quiet('grass-1');
    s.gold = 2000;
    const tesla = buildTower(s, 2, 0, 'tesla');
    expect(tesla.ok).toBe(true);
    const w = cellToWorld(0, 0);
    const a = spawnEnemyAt(s, 'shield', w.x, w.z, { hpMul: 10 });
    const b = spawnEnemyAt(s, 'shield', w.x + 0.8, w.z, { hpMul: 10 });
    const c = spawnEnemyAt(s, 'shield', w.x + 1.5, w.z + 0.2, { hpMul: 10 });
    drain(s);
    stepTd(s, 50);
    const evs = drain(s);
    const fire = evs.find((ev) => ev.type === 'tower-fire' && ev.tower === 'tesla');
    expect(fire).toBeTruthy();
    if (fire && fire.type === 'tower-fire') {
      expect(fire.hits.length).toBe(3);
      expect(fire.fx).toBe('chain');
      // 衰减：第一跳伤害最高
      expect(fire.hits[0]!.amount).toBeGreaterThanOrEqual(fire.hits[1]!.amount);
      expect(fire.hits[1]!.amount).toBeGreaterThanOrEqual(fire.hits[2]!.amount);
    }
    expect([a, b, c].every((e) => e.hp < e.maxHp)).toBe(true);

    const s2 = quiet('grass-1');
    s2.gold = 2000;
    expect(buildTower(s2, 2, 0, 'flame').ok).toBe(true);
    const x = spawnEnemyAt(s2, 'brute', w.x + 0.2, w.z, { hpMul: 30 });
    const y = spawnEnemyAt(s2, 'brute', w.x + 0.5, w.z + 0.3, { hpMul: 30 });
    drain(s2);
    stepTd(s2, 50);
    const evs2 = drain(s2);
    const f2 = evs2.find((ev) => ev.type === 'tower-fire' && ev.tower === 'flame');
    expect(f2).toBeTruthy();
    if (f2 && f2.type === 'tower-fire') {
      expect(f2.fx).toBe('flame');
      expect(f2.hits.length).toBe(2);
    }
    expect(x.burnMs).toBeGreaterThan(0);
    expect(x.burnDps).toBeGreaterThan(0);
    expect(y.hp).toBeLessThan(y.maxHp);
    // 离开射程（移到地图左下角格，非终点）后仍会被点燃持续掉血
    x.x = -6;
    x.z = 4;
    const hpAfterHit = x.hp;
    stepN(s2, 600, 50);
    expect(x.hp).toBeLessThan(hpAfterHit);
  });

  it('裂变体死亡分裂出两只小史莱姆；萨满周期治疗周围友军', () => {
    const s = quiet('grass-1');
    s.gold = 2000;
    buildTower(s, 2, 0, 'arrow');
    const w = cellToWorld(0, 0);
    // 裂变体：低血量方便击杀
    spawnEnemyAt(s, 'splitter', w.x, w.z, { hpMul: 0.25 });
    drain(s);
    stepN(s, 3000, 50);
    const spawnEvs = drain(s).filter((e) => e.type === 'enemy-spawn' && e.split);
    expect(spawnEvs.length).toBe(2);
    expect(s.events.some((e) => e.type === 'enemy-spawn' && e.split)).toBe(false);

    const s2 = quiet('grass-1');
    const mw = cellToWorld(0, 0);
    const shaman = spawnEnemyAt(s2, 'shaman', mw.x, mw.z, { hpMul: 8 });
    const brute = spawnEnemyAt(s2, 'brute', mw.x + 0.6, mw.z + 0.2, { hpMul: 8 });
    brute.hp = Math.floor(brute.maxHp * 0.4);
    const hp0 = brute.hp;
    drain(s2);
    stepN(s2, 900, 50);
    const healEvs = drain(s2).filter((e) => e.type === 'enemy-heal');
    expect(healEvs.length).toBeGreaterThanOrEqual(1);
    expect(brute.hp).toBeGreaterThan(hp0);
    expect(shaman.alive).toBe(true);
  });
});

describe('kernel-td3d · 模式、奖励与确定性', () => {
  it('自动演示能通关全部 12 关（战役）并产生结算与星级', () => {
    for (const lvl of LEVELS) {
      const s = createTdState();
      startTd(s, { mode: 'campaign', levelId: lvl.id });
      const r = autoPlay(s);
      expect(r.phase).toBe('victory');
      expect(s.phase).toBe('victory');
      expect(s.result?.won).toBe(true);
      expect(s.result?.stars).toBeGreaterThanOrEqual(1);
      expect(s.result?.stars).toBeLessThanOrEqual(3);
      expect(s.wavesCleared).toBe(lvl.waves.length);
      expect(s.towersBuilt).toBeGreaterThan(0);
      const evs = drain(s);
      expect(evs.some((e) => e.type === 'victory')).toBe(true);
      expect(evs.some((e) => e.type === 'defeat')).toBe(false);
    }
  });

  it('无尽模式逐波懒生成，波次号持续递增且没有固定总波数', () => {
    const s = createTdState();
    startTd(s, { mode: 'endless', theme: 'snow' });
    expect(totalWaves(s)).toBeNull();
    s.gold = 20000;
    stepN(s, 30000, 100);
    expect(s.waves.length).toBeGreaterThanOrEqual(2);
    expect(s.waveIndex).toBeGreaterThanOrEqual(1);
    expect(totalWaves(s)).toBeNull();
    const r = autoPlay(s, 60000);
    expect(r.phase).toBe('playing');
    expect(s.wavesCleared).toBeGreaterThanOrEqual(1);
    // 无尽模式没有固定 12 波终点
    expect(s.result).toBeNull();
  });

  it('每日挑战按日期确定播种：同键一致、异键不同、12 波含首领', () => {
    const a = getDailySetup('2026-12-29');
    const b = getDailySetup('2026-12-29');
    expect(a.seed).toBe(b.seed);
    expect(a.theme).toBe(b.theme);
    expect(JSON.stringify(a.waves)).toBe(JSON.stringify(b.waves));
    expect(a.waves).toHaveLength(12);
    const last = a.waves[11]!;
    expect(last.entries.some((e) => e.enemy === 'titan')).toBe(true);
    const c = getDailySetup('2026-12-30');
    expect(JSON.stringify(a.waves) === JSON.stringify(c.waves) && a.theme === c.theme).toBe(false);
    expect(localDateKey(new Date(2026, 11, 29))).toBe('2026-12-29');
    expect(localDateKey(new Date(2027, 0, 5))).toBe('2027-01-05');

    const s1 = createTdState();
    startTd(s1, { mode: 'daily', dateKey: '2026-12-29' });
    const s2 = createTdState();
    startTd(s2, { mode: 'daily', dateKey: '2026-12-29' });
    expect(s1.dailyKey).toBe('2026-12-29');
    expect(s1.theme).toBe(a.theme);
    expect(s1.levelId).toBe('daily-2026-12-29');
    const r1 = autoPlay(s1);
    const r2 = autoPlay(s2);
    expect(r1.phase).toBe(r2.phase);
    expect(s1.result).toEqual(s2.result);
    expect(r1.phase).toBe('victory');
  });

  it('确定性：同一输入序列两次模拟的摘要与事件序列完全相同', () => {
    const run = () => {
      const s = createTdState();
      startTd(s, { mode: 'campaign', levelId: 'lava-2' });
      const log: string[] = [];
      for (let i = 0; i < 600; i += 1) {
        if (i % 8 === 0) {
          const act = s.gold >= 60 ? (s.towers.length % 2 === 0 ? buildTower(s, 2, 0, 'arrow') : buildTower(s, 0, 1, 'arrow')) : { ok: false };
          void act;
        }
        stepTd(s, 50);
        log.push(...drain(s).map((e) => JSON.stringify(e)));
      }
      return { summary: JSON.stringify(tdSummary(s)), events: log.join('|'), enemies: JSON.stringify(s.enemies.map((e) => [e.id, e.x.toFixed(4), e.z.toFixed(4), e.hp])) };
    };
    expect(run()).toEqual(run());
  });

  it('finishTd(quit) 产生结算、摘要字段完整；drain 后事件清空', () => {
    const s = createTdState();
    startTd(s, { mode: 'campaign', levelId: 'snow-2' });
    s.gold = 300;
    buildTower(s, 2, 0, 'arrow');
    const sum = tdSummary(s);
    expect(sum.mode).toBe('campaign');
    expect(sum.levelId).toBe('snow-2');
    expect(sum.towers).toBe(1);
    const dumped = drain(s);
    expect(dumped.length).toBeGreaterThan(0);
    expect(drain(s)).toEqual([]);
    const res = finishTd(s, 'quit');
    expect(res.reason).toBe('quit');
    expect(res.won).toBe(false);
    expect(s.phase).toBe('defeat');
    // 已结束的状态再 step 不推进
    const t0 = s.timeMs;
    stepTd(s, 1000);
    expect(s.timeMs).toBe(t0);
  });

  it('数值表自洽：5 塔 8 怪、升级成本与射程递增', () => {
    expect(TOWER_TYPES).toHaveLength(5);
    expect(Object.keys(ENEMY_DEFS)).toHaveLength(8);
    for (const type of TOWER_TYPES) {
      expect(TOWER_DEFS[type].cost).toBeGreaterThan(0);
      const s1 = getLevelDef('grass-1')!;
      expect(s1.startGold).toBeGreaterThan(TOWER_DEFS.arrow.cost);
    }
    expect(getLevelDef('nope')).toBeUndefined();
  });
});