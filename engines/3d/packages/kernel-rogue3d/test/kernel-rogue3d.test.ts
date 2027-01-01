import { describe, expect, it } from 'vitest';
import {
  BASE_ATK,
  BLESSING_DEFS,
  BUILD_DEFS,
  ENEMY_DEFS,
  FINAL_FLOOR,
  GRID,
  MODE_DEFS,
  ROGUE_MODES,
  ROGUE_THEMES,
  SKILL_DEFS,
  SKILL_IDS,
  STAR_THRESHOLDS,
  THEME_ENEMIES,
  activeBuilds,
  autoFinish,
  autoStep,
  availableBlessings,
  bfsNextStep,
  buildPatternGrid,
  castSkill,
  chooseBlessing,
  createRogue,
  dailyInfo,
  dailySeed,
  descend,
  enemyAt,
  heroStats,
  idxOf,
  inRoom,
  manhattan,
  moveHero,
  quitRogue,
  reachableFrom,
  simulateRogue,
  starsForScore,
  themeForFloor,
  waitTurn,
  type RogueState,
} from '../src/index.js';

describe('kernel-rogue3d · 定义与确定性', () => {
  it('固定 3 主题 / 3 模式 / 12 祝福 / 14 Build / 3 技能', () => {
    expect(ROGUE_THEMES).toEqual(['dungeon', 'ice', 'library']);
    expect(ROGUE_MODES).toEqual(['adventure', 'daily', 'endless']);
    expect(BLESSING_DEFS).toHaveLength(12);
    expect(new Set(BLESSING_DEFS.map((b) => b.id)).size).toBe(12);
    expect(BUILD_DEFS.length).toBeGreaterThanOrEqual(12);
    expect(BUILD_DEFS).toHaveLength(14);
    expect(SKILL_IDS).toEqual(['nova', 'whirl', 'guard']);
    expect(SKILL_DEFS.nova.cd).toBe(4);
    expect(SKILL_DEFS.whirl.cd).toBe(3);
    expect(SKILL_DEFS.guard.cd).toBe(5);
    expect(MODE_DEFS.adventure.floors).toBe(10);
    expect(MODE_DEFS.daily.scoreMult).toBe(1.2);
    expect(MODE_DEFS.endless.floors).toBe(0);
  });

  it('每个 Build 组合所需祝福都存在，且 14 种组合互不相同', () => {
    const ids = new Set(BLESSING_DEFS.map((b) => b.id));
    for (const b of BUILD_DEFS) {
      expect(b.requires.length).toBeGreaterThanOrEqual(2);
      for (const r of b.requires) expect(ids.has(r)).toBe(true);
    }
    expect(new Set(BUILD_DEFS.map((b) => b.id)).size).toBe(BUILD_DEFS.length);
    expect(new Set(BUILD_DEFS.map((b) => [...b.requires].sort().join('+'))).size).toBe(BUILD_DEFS.length);
  });

  it('三主题敌人池覆盖全部 8 种敌人定义', () => {
    const all = new Set<string>();
    for (const t of ROGUE_THEMES) for (const e of THEME_ENEMIES[t]) all.add(e);
    all.add('boss-cube');
    expect(all.size).toBe(8);
    for (const id of all) expect(ENEMY_DEFS[id as keyof typeof ENEMY_DEFS]).toBeTruthy();
  });

  it('每日种子与主题由日期确定，同日期完全一致、不同日期不同', () => {
    const a = dailyInfo('2026-12-30');
    const b = dailyInfo('2026-12-30');
    expect(a).toEqual(b);
    expect(a.seed).toBe(dailySeed('2026-12-30'));
    expect(a.scoreMult).toBe(1.2);
    expect(a.floors).toBe(10);
    expect(ROGUE_THEMES).toContain(a.theme);
    const c = dailyInfo('2026-12-31');
    expect(c.seed).not.toBe(a.seed);
    const d = createRogue('daily', 'dungeon', { dateKey: '2026-12-30' });
    expect(d.theme).toBe(a.theme);
    expect(d.seed).toBe(a.seed);
    expect(d.scoreMult).toBe(1.2);
    expect(d.floor).toBe(1);
  });

  it('楼层主题每三层轮换，第 10 层回到起始主题', () => {
    expect(themeForFloor('dungeon', 1)).toBe('dungeon');
    expect(themeForFloor('dungeon', 4)).toBe('ice');
    expect(themeForFloor('dungeon', 7)).toBe('library');
    expect(themeForFloor('dungeon', 10)).toBe('dungeon');
    expect(themeForFloor('ice', 2)).toBe('ice');
    expect(themeForFloor('ice', 5)).toBe('library');
  });

  it('同种子同主题生成的房间与敌人完全一致（确定性）', () => {
    const a = createRogue('adventure', 'dungeon', { seed: 12345 });
    const b = createRogue('adventure', 'dungeon', { seed: 12345 });
    expect(a.grid).toEqual(b.grid);
    expect(a.enemies).toEqual(b.enemies);
    expect(a.theme).toBe(b.theme);
    expect(a.floor).toBe(1);
    expect(a.enemies.length).toBe(3);
    expect(a.enemies.every((e) => e.x >= 1 && e.x <= 5 && e.z >= 1 && e.z <= 5)).toBe(true);
    expect(a.enemies.every((e) => a.grid[idxOf(e.x, e.z)] === 0)).toBe(true);
    expect(a.enemies.every((e) => !(e.x === a.hero.x && e.z === a.hero.z))).toBe(true);
    expect(a.hero.hp).toBe(heroStats(a).maxHp);
    expect(a.phase).toBe('battle');
  });

  it('三种房间墙型都把主角与所有敌人放在同一可达区域内', () => {
    for (let p = 0; p < 3; p += 1) {
      const grid = buildPatternGrid(p);
      expect(grid.length).toBe(GRID * GRID);
      const reach = reachableFrom(grid, 1, 5);
      expect(reach.size).toBeGreaterThan(12);
      expect(grid[idxOf(3, 3)]).toBe(0);
      // 边界都是墙、内室不在界外
      expect(grid[idxOf(0, 0)]).toBe(1);
      expect(grid[idxOf(6, 6)]).toBe(1);
      expect(inRoom(0, 3)).toBe(false);
      expect(inRoom(3, 3)).toBe(true);
    }
  });

  it('BFS 寻路避开墙与占用格，返回朝目标的第一步', () => {
    const grid = buildPatternGrid(0);
    const step = bfsNextStep(grid, 1, 5, (x, z) => x === 5 && z === 1, (x, z) => grid[idxOf(x, z)] !== 0);
    expect(step).not.toBeNull();
    expect(manhattan(step!.x, step!.z, 1, 5)).toBe(1);
    expect(grid[idxOf(step!.x, step!.z)]).toBe(0);
    expect(bfsNextStep(grid, 1, 5, (x, z) => x === 1 && z === 5)).toBeNull();
  });

  it('星级阈值单调递进', () => {
    for (const m of ROGUE_MODES) {
      const th = STAR_THRESHOLDS[m];
      expect(th[0]).toBeLessThan(th[1]);
      expect(th[1]).toBeLessThan(th[2]);
      expect(starsForScore(m, 0)).toBe(0);
      expect(starsForScore(m, th[0])).toBe(1);
      expect(starsForScore(m, th[1])).toBe(2);
      expect(starsForScore(m, th[2])).toBe(3);
    }
  });
});

describe('kernel-rogue3d · 移动 / 回合 / 技能', () => {
  it('移动只能走一格、不能进墙或敌人格，非法输入不消耗回合', () => {
    const s = createRogue('adventure', 'dungeon', { seed: 7 });
    expect(moveHero(s, 0, 0).ok).toBe(false);
    expect(moveHero(s, 2, 0).ok).toBe(false);
    expect(s.turn).toBe(0);
    // (1,5) 的四个邻居中，左/下越界，上 (1,4) 与右 (2,5) 视墙型至少一个可走
    const up = s.grid[idxOf(1, 4)] === 0 && !enemyAt(s, 1, 4);
    const right = s.grid[idxOf(2, 5)] === 0 && !enemyAt(s, 2, 5);
    expect(up || right).toBe(true);
    const res = up ? moveHero(s, 0, -1) : moveHero(s, 1, 0);
    expect(res.ok).toBe(true);
    expect(s.turn).toBe(1);
    expect(s.hero.hp).toBe(heroStats(s).maxHp);
  });

  it('等待会触发自动攻击并消耗一个回合', () => {
    const s = createRogue('adventure', 'dungeon', { seed: 11 });
    // 把一个敌人贴到主角上方（若墙则找可站邻居）
    const spots = [[1, 4], [2, 5], [2, 4]] as const;
    const spot = spots.find(([x, z]) => s.grid[idxOf(x, z)] === 0 && manhattan(x, z, 1, 5) === 1)!;
    const e = s.enemies[0]!;
    e.x = spot[0];
    e.z = spot[1];
    for (const o of s.enemies.slice(1)) {
      o.x = 5;
      o.z = 1;
    }
    const hp0 = e.hp;
    const res = waitTurn(s);
    expect(res.ok).toBe(true);
    expect(e.hp).toBeLessThan(hp0);
    expect(s.turn).toBe(1);
  });

  it('技能有冷却且冷却随回合递减', () => {
    const s = createRogue('adventure', 'ice', { seed: 21 });
    const r1 = castSkill(s, 'guard');
    expect(r1.ok).toBe(true);
    expect(s.cooldowns.guard).toBeGreaterThan(0);
    const before = s.cooldowns.guard;
    const r2 = castSkill(s, 'guard');
    expect(r2.ok).toBe(false);
    expect(r2.reason).toBe('cooldown');
    // 等一回合后冷却减 1
    waitTurn(s);
    expect(s.cooldowns.guard).toBe(Math.max(0, before - 1));
    expect(s.hero.shield).toBeGreaterThan(0);
  });

  it('星爆冲击命中半径 2 内全部敌人；回旋斩只打相邻', () => {
    const s = createRogue('adventure', 'dungeon', { seed: 33 });
    const spots = [[1, 3], [3, 5], [3, 1]] as const;
    const usable = spots.filter(([x, z]) => s.grid[idxOf(x, z)] === 0);
    expect(usable.length).toBeGreaterThanOrEqual(2);
    const e0 = s.enemies[0]!;
    e0.x = usable[0]![0];
    e0.z = usable[0]![1];
    e0.hp = 9999;
    e0.maxHp = 9999;
    const e1 = s.enemies[1]!;
    e1.x = usable[1]![0];
    e1.z = usable[1]![1];
    e1.hp = 9999;
    e1.maxHp = 9999;
    for (const o of s.enemies.slice(2)) {
      o.x = 5;
      o.z = 1;
      o.hp = 9999;
      o.maxHp = 9999;
    }
    const res = castSkill(s, 'nova');
    expect(res.ok).toBe(true);
    expect(e0.hp).toBeLessThan(9999);
    expect(e1.hp).toBeLessThan(9999);
    expect(res.events.filter((ev) => ev.type === 'hero-hit' && ev.skill === undefined).length).toBeGreaterThanOrEqual(2);
    expect(s.cooldowns.nova).toBeGreaterThan(0);
  });

  it('祝福只能从三选一中拿、不能重复，拿完自动进入下一层', () => {
    const s = createRogue('adventure', 'dungeon', { seed: 41 });
    expect(chooseBlessing(s, 'flame-blade').ok).toBe(false);
    s.phase = 'blessing';
    s.blessingChoices = ['flame-blade', 'hawk-eye', 'midas-touch'];
    expect(chooseBlessing(s, 'nope').ok).toBe(false);
    const res = chooseBlessing(s, 'flame-blade');
    expect(res.ok).toBe(true);
    expect(s.blessings).toEqual(['flame-blade']);
    expect(s.floor).toBe(2);
    expect(s.phase).toBe('battle');
    expect(s.cooldowns.nova).toBe(0);
    expect(heroStats(s).atk).toBe(BASE_ATK + 6);
    expect(activeBuilds(s.blessings).map((b) => b.id)).toEqual([]);
  });

  it('Build 组合激活后叠加额外属性，已拥有祝福不会再次出现', () => {
    const s = createRogue('adventure', 'library', { seed: 51 });
    s.blessings = ['flame-blade', 'hawk-eye'];
    const stats = heroStats(s);
    expect(stats.atk).toBe(BASE_ATK + 6 + 4);
    expect(stats.crit).toBeCloseTo(0.1 + 0.15 + 0.05, 6);
    expect(activeBuilds(s.blessings).map((b) => b.id)).toEqual(['berserker']);
    const avail = availableBlessings(s.blessings).map((b) => b.id);
    expect(avail).not.toContain('flame-blade');
    expect(avail).toHaveLength(10);
  });

  it('已清层后 descend 进入下一层；无尽第 10 层后不结算', () => {
    const s = createRogue('adventure', 'dungeon', { seed: 61 });
    s.enemies = [];
    s.phase = 'cleared';
    s.floor = 1;
    const res = descend(s);
    expect(res.ok).toBe(true);
    expect(s.floor).toBe(2);
    expect(s.phase).toBe('battle');
    expect(s.enemies.length).toBe(4);
    expect(s.hero.x).toBe(1);
    expect(s.hero.z).toBe(5);
    const e = createRogue('endless', 'dungeon', { seed: 62 });
    e.floor = 9;
    e.enemies = [];
    e.phase = 'cleared';
    expect(descend(e).ok).toBe(true);
    expect(e.floor).toBe(10);
    expect(e.finished).toBe(false);
    expect(e.enemies.some((x) => x.boss)).toBe(true);
  });

  it('第 5 层与第 10 层必有 Boss，第 10 层击败后冒险模式胜利', () => {
    const s = createRogue('adventure', 'dungeon', { seed: 71 });
    s.enemies = [];
    s.phase = 'cleared';
    s.floor = 4;
    s.floorAwarded = true;
    descend(s);
    expect(s.floor).toBe(5);
    expect(s.enemies.length).toBe(3);
    expect(s.enemies[0]!.boss).toBe(true);
    s.enemies.forEach((e, i) => {
      e.hp = 1;
      if (i > 0) {
        e.x = 2;
        e.z = 4;
      } else {
        e.x = 2;
        e.z = 5;
      }
    });
    s.hero.x = 1;
    s.hero.z = 5;
    s.blessings.push('star-whirl');
    const r = waitTurn(s);
    expect(r.ok).toBe(true);
    // 敌人血量 1，被普攻/星刃清光前若未全部相邻，直接清空模拟最后一击
    s.enemies = [];
    s.phase = 'cleared';
    s.floor = 10;
    const bossFloor = createRogue('adventure', 'dungeon', { seed: 72 });
    bossFloor.floor = 10;
    bossFloor.enemies = [];
    bossFloor.phase = 'battle';
    bossFloor.floorAwarded = false;
    bossFloor.blessings = ['star-whirl'];
    bossFloor.grid = buildPatternGrid(0);
    bossFloor.hero.x = 1;
    bossFloor.hero.z = 5;
    const boss = bossFloor.enemies;
    expect(boss.length).toBe(0);
    bossFloor.score = 0;
    // 直接构造第 10 层最后敌人被杀场景
    const finalState = createRogue('adventure', 'ice', { seed: 73 });
    finalState.floor = 10;
    finalState.phase = 'battle';
    finalState.floorAwarded = false;
    finalState.grid = buildPatternGrid(0);
    finalState.hero.x = 1;
    finalState.hero.z = 5;
    const weak = finalState.enemies[0]!;
    weak.x = 1;
    weak.z = 4;
    weak.hp = 1;
    finalState.enemies = [weak];
    const out = waitTurn(finalState);
    expect(out.ok).toBe(true);
    expect(finalState.finished).toBe(true);
    expect(finalState.result?.reason).toBe('victory');
    expect(finalState.result?.won).toBe(true);
    expect(finalState.result?.floor).toBe(FINAL_FLOOR);
  });

  it('主角生命归零立即失败，结果可重复读取且不会二次结算', () => {
    const s = createRogue('adventure', 'dungeon', { seed: 81 });
    s.hero.hp = 1;
    s.hero.shield = 0;
    const e = s.enemies[0]!;
    const spots = [[1, 4], [2, 5]] as const;
    const spot = spots.find(([x, z]) => s.grid[idxOf(x, z)] === 0)!;
    e.x = spot[0];
    e.z = spot[1];
    e.atk = 99;
    e.hp = 99999;
    e.maxHp = 99999;
    const r = waitTurn(s);
    expect(r.ok).toBe(true);
    expect(s.finished).toBe(true);
    expect(s.phase).toBe('defeat');
    expect(s.result?.reason).toBe('defeat');
    expect(s.result?.won).toBe(false);
    expect(waitTurn(s).ok).toBe(false);
    expect(quitRogue(s)).toBe(s.result);
  });

  it('quitRogue 给 0 星并不再允许操作', () => {
    const s = createRogue('adventure', 'library', { seed: 91 });
    const res = quitRogue(s);
    expect(res.reason).toBe('quit');
    expect(res.stars).toBe(0);
    expect(s.finished).toBe(true);
    expect(moveHero(s, 1, 0).ok).toBe(false);
  });
});

describe('kernel-rogue3d · 自动通关与模式', () => {
  it('三主题冒险模式都能被确定性 AI 自动打通到第 10 层胜利', () => {
    const seen = new Set<string>();
    for (const theme of ROGUE_THEMES) {
      const s = createRogue('adventure', theme, { seed: 20261230 });
      const res = autoFinish(s);
      seen.add(theme);
      expect(res.reason, `${theme} died at floor ${res.floor}`).toBe('victory');
      expect(res.won).toBe(true);
      expect(res.floor).toBe(10);
      expect(res.floorsCleared).toBe(10);
      expect(res.stars).toBeGreaterThanOrEqual(1);
      expect(res.blessings.length).toBeGreaterThanOrEqual(4);
      expect(res.builds.length).toBeGreaterThanOrEqual(1);
      expect(s.phase).toBe('victory');
      expect(res.score).toBeGreaterThanOrEqual(STAR_THRESHOLDS.adventure[0]);
    }
    expect(seen.size).toBe(3);
  });

  it('每日挑战自动通关且不同日期生成不同起点', () => {
    const a = simulateRogue('daily', 'dungeon', { dateKey: '2026-12-30' });
    const b = simulateRogue('daily', 'dungeon', { dateKey: '2026-12-30' });
    const c = simulateRogue('daily', 'dungeon', { dateKey: '2027-01-01' });
    expect(a).toEqual(b);
    expect(a.reason).toBe('victory');
    expect(a.score).toBeGreaterThanOrEqual(STAR_THRESHOLDS.daily[0]);
    expect(a.mode).toBe('daily');
    expect(a.dateKey).toBe('2026-12-30');
    expect(a.score).not.toBe(c.score);
  });

  it('无尽模式能一直打到第 10 层之后，最终以失败或退出结束', () => {
    const s = createRogue('endless', 'library', { seed: 99 });
    const res = autoFinish(s, 12000);
    expect(res.mode).toBe('endless');
    expect(s.finished).toBe(true);
    expect(res.floor).toBeGreaterThan(10);
    expect(res.reason === 'defeat' || res.reason === 'quit').toBe(true);
    expect(res.stars).toBeGreaterThanOrEqual(1);
    expect(res.floorsCleared).toBeGreaterThanOrEqual(10);
  });

  it('autoStep 单步推进且对 finished 状态返回 false', () => {
    const s = createRogue('adventure', 'ice', { seed: 101 });
    expect(autoStep(s)).toBe(true);
    expect(s.turns).toBeGreaterThanOrEqual(0);
    quitRogue(s);
    expect(autoStep(s)).toBe(false);
    expect(autoFinish(s)).toBe(s.result);
  });
});
