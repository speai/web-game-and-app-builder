import { describe, expect, it } from 'vitest';
import {
  BASE_CLEAR_SCORE,
  bfsReachable,
  dailySeed,
  generateDailyLevel,
  LEVEL_VERSION,
  parseLevel,
  proveSolvable,
  starsForCollected,
  timeBonusScore,
  validateLevel,
  type LevelSource,
} from '../src/index.js';

const SIMPLE: LevelSource = {
  id: 'test-simple',
  nameZh: '测试',
  nameEn: 'Test',
  theme: 0,
  grid: [
    '#######',
    '#S.*..#',
    '#.###.#',
    '#..*G.#',
    '#.#F#.#',
    '#*>.<.#',
    '#######',
  ],
  movers: [{ col: 5, row: 1, axis: 'z', range: 2, periodMs: 2000 }],
  flipper: { periodMs: 3000, phaseMs: 200 },
  parMs: 20000,
};

describe('level · 解析与校验', () => {
  it('合法关卡解析出各类格子', () => {
    const res = validateLevel(SIMPLE, { requireSolvable: true });
    expect(res.ok, res.errors.join('; ')).toBe(true);
    const lv = res.level!;
    expect(lv.width).toBe(7);
    expect(lv.height).toBe(7);
    expect(lv.start).toEqual({ col: 1, row: 1 });
    expect(lv.goal).toEqual({ col: 4, row: 3 });
    expect(lv.stars).toHaveLength(3);
    expect(lv.flippers).toHaveLength(1);
    expect(lv.flippers[0]).toEqual({ col: 3, row: 4 });
    expect(lv.conveyors).toHaveLength(2);
    expect(lv.conveyors[0]).toMatchObject({ col: 2, row: 5, dx: 1, dz: 0 });
    expect(lv.conveyors[1]).toMatchObject({ col: 4, row: 5, dx: -1, dz: 0 });
    expect(lv.moverCells).toHaveLength(3); // (5,1) (5,2) (5,3)
    expect(lv.flipperPeriodMs).toBe(3000);
    expect(lv.flipperPhaseMs).toBe(200);
    expect(LEVEL_VERSION).toBe('0.12.0');
  });

  it('外圈不是墙 → 报错', () => {
    const bad = { ...SIMPLE, grid: ['S.....#', '#.....#', '#.....#', '#.....#', '#.....#', '#....G#', '#######'] };
    const res = validateLevel(bad);
    expect(res.ok).toBe(false);
    expect(res.errors.join(' ')).toContain('外圈');
  });

  it('起点/终点数量、行宽、未知字符', () => {
    expect(validateLevel({ ...SIMPLE, grid: ['#######', '#.....#', '#..*..#', '#....G#', '#.....#', '#.....#', '#######'] }).errors.join(' ')).toContain('起点');
    expect(validateLevel({ ...SIMPLE, grid: ['#######', '#S...*#', '#.###.#', '#.....#', '#.#F#.#', '#*>.<.#', '#######'] }).errors.join(' ')).toContain('终点');
    const ragged = { ...SIMPLE, grid: SIMPLE.grid.map((r, i) => (i === 2 ? r.slice(0, 5) : r)) };
    expect(validateLevel(ragged).errors.join(' ')).toContain('宽度');
    const unknown = { ...SIMPLE, grid: ['#######', '#S.?.*#', '#.###.#', '#...G.#', '#.#F#.#', '#*>.<.#', '#######'] };
    expect(validateLevel(unknown).errors.join(' ')).toContain("未知字符 '?'");
  });

  it('没有星星 → 报错', () => {
    const noStar = { ...SIMPLE, grid: ['#######', '#S....#', '#.###.#', '#...G.#', '#.#F#.#', '#...<.#', '#######'] };
    expect(validateLevel(noStar).errors.join(' ')).toContain('至少需要 1 颗星');
  });

  it('移动挡板扫掠格必须是地板，越界/越内圈报错', () => {
    const bad = { ...SIMPLE, movers: [{ col: 5, row: 1, axis: 'z' as const, range: 5, periodMs: 2000 }] };
    const res = validateLevel(bad);
    expect(res.ok).toBe(false);
    expect(res.errors.join(' ')).toContain('扫掠');
    const lowPeriod = { ...SIMPLE, movers: [{ col: 5, row: 1, axis: 'x' as const, range: 1, periodMs: 100 }] };
    expect(validateLevel(lowPeriod).errors.join(' ')).toContain('periodMs');
  });
});

describe('level · 连通性与可解性', () => {
  it('静态连通：终点与全部星星可达', () => {
    const lv = parseLevel(SIMPLE);
    const r = bfsReachable(lv);
    expect(r.goalReachable).toBe(true);
    expect(r.unreachableStars).toEqual([]);
    expect(r.starsReachable).toEqual([0, 1, 2]);
  });

  it('被墙隔开的星星不可达，且 requireSolvable 拒绝', () => {
    const blocked: LevelSource = {
      ...SIMPLE,
      id: 'test-blocked',
      grid: ['#######', '#S....#', '#.###.#', '#...G.#', '####F.#', '#*#<..#', '#######'],
      movers: [],
    };
    const lv = parseLevel(blocked, { requireSolvable: false });
    const r = bfsReachable(lv);
    expect(r.goalReachable).toBe(true);
    expect(r.unreachableStars).toEqual([0]);
    expect(validateLevel(blocked, { requireSolvable: true }).ok).toBe(false);
  });

  it('可解性证明：给出集齐全部星星并到达终点所需的最短步数', () => {
    const lv = parseLevel(SIMPLE);
    const p = proveSolvable(lv);
    expect(p.solvable).toBe(true);
    expect(p.fullMask).toBe(7);
    expect(p.starTotal).toBe(3);
    expect(p.minSteps).toBeGreaterThan(4);
    expect(p.statesExplored).toBeGreaterThan(0);
  });

  it('移动挡板扫掠格按障碍保守处理：若唯一通路被挡，证明不可解', () => {
    const oneWay: LevelSource = {
      id: 'test-blocked-by-mover',
      nameZh: '挡路',
      nameEn: 'Blocked by mover',
      theme: 1,
      grid: ['#######', '#S#.*G#', '#.#.#.#', '#.#.#.#', '#.#.#.#', '#.....#', '#######'],
      movers: [{ col: 3, row: 5, axis: 'x', range: 2, periodMs: 2000 }],
    };
    const lv = parseLevel(oneWay, { requireSolvable: false });
    expect(bfsReachable(lv).goalReachable).toBe(false);
    expect(proveSolvable(lv).solvable).toBe(false);
    expect(validateLevel(oneWay, { requireSolvable: true }).ok).toBe(false);
  });
});

describe('level · 评星与计分', () => {
  it('0–1 颗 1 星、2 颗 2 星、3 颗 3 星', () => {
    expect(starsForCollected(0)).toBe(1);
    expect(starsForCollected(1)).toBe(1);
    expect(starsForCollected(2)).toBe(2);
    expect(starsForCollected(3)).toBe(3);
    expect(starsForCollected(9)).toBe(3);
  });
  it('加时奖励：整秒折算、下限 0、上限 60 秒', () => {
    expect(timeBonusScore(30000, 0)).toBe(30 * 15);
    expect(timeBonusScore(120000, 0)).toBe(60 * 15);
    expect(timeBonusScore(30000, 29500)).toBe(0);
    expect(timeBonusScore(30000, 21900)).toBe(8 * 15);
    expect(timeBonusScore(30000, 99999)).toBe(0);
    expect(BASE_CLEAR_SCORE).toBe(1000);
  });
});

describe('level · 每日关卡生成', () => {
  it('同一日期生成完全一致的关卡，且校验 + 可解', () => {
    const a = generateDailyLevel('2026-12-27');
    const b = generateDailyLevel('2026-12-27');
    expect(a).toEqual(b);
    expect(dailySeed('2026-12-27')).toBe(dailySeed('2026-12-27'));
    const res = validateLevel(a, { requireSolvable: true });
    expect(res.ok).toBe(true);
    const lv = res.level!;
    expect(lv.width).toBe(9);
    expect(lv.height).toBe(9);
    expect(lv.stars).toHaveLength(3);
  });

  it('连续 30 天都通过结构校验与可解性证明，且不同日期不完全相同', () => {
    const seen = new Set<string>();
    for (let d = 1; d <= 30; d += 1) {
      const key = `2026-12-${String(d).padStart(2, '0')}`;
      const src = generateDailyLevel(key);
      const res = validateLevel(src, { requireSolvable: true });
      expect(res.ok, `${key}: ${res.errors.join('; ')}`).toBe(true);
      const p = proveSolvable(res.level!);
      expect(p.solvable).toBe(true);
      expect(p.minSteps).toBeGreaterThanOrEqual(10);
      seen.add(src.grid.join('/'));
    }
    expect(seen.size).toBeGreaterThan(20);
  });
});