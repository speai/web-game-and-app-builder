import { describe, expect, it } from 'vitest';
import {
  PLATFORM_LEVEL_PACK,
  PLATFORM_WORLD_NAMES,
  analyzePlatformLevel,
  compilePlatformLevel,
  getPlatformLevelSource,
  parsePlatformLevel,
  validatePlatformLevel,
  validatePlatformPack,
} from '../src/platformer.js';

describe('platformer levels (0.11.0)', () => {
  it('关卡包：12 关、3 世界各 4 关、id 唯一、全部通过可解性校验', () => {
    expect(PLATFORM_LEVEL_PACK.length).toBe(12);
    expect(PLATFORM_WORLD_NAMES.length).toBe(3);
    const res = validatePlatformPack();
    expect(res.errors).toEqual([]);
    expect(res.ok).toBe(true);
    const per = [0, 0, 0];
    for (const lv of PLATFORM_LEVEL_PACK) per[lv.world] = (per[lv.world] ?? 0) + 1;
    expect(per).toEqual([4, 4, 4]);
    expect(new Set(PLATFORM_LEVEL_PACK.map((l) => l.id)).size).toBe(12);
  });

  it('每关至少 3 颗星、ASCII 行宽一致且可解析出平台/星星/终点', () => {
    for (const src of PLATFORM_LEVEL_PACK) {
      const parsed = parsePlatformLevel(src);
      expect(parsed.stars.length).toBeGreaterThanOrEqual(3);
      expect(parsed.platforms.length).toBeGreaterThanOrEqual(3);
      expect(parsed.goal.x).toBeTypeOf('number');
      expect(parsed.rows.every((r) => r.length === parsed.width)).toBe(true);
      expect(parsed.width).toBe(13);
    }
  });

  it('BFS 可解性与路径：每关 goalReachable 且无不可达平台/星星', () => {
    for (const src of PLATFORM_LEVEL_PACK) {
      const parsed = parsePlatformLevel(src);
      const a = analyzePlatformLevel(parsed);
      expect(a.goalReachable, src.id).toBe(true);
      expect(a.unreachablePlatforms, src.id).toEqual([]);
      expect(a.starsReachable.every(Boolean), src.id).toBe(true);
      expect(a.path.length, src.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('非法关卡被校验拒绝：缺起点 / 缺终点 / 非法字符 / 宽度不齐 / 不可达', () => {
    const base = getPlatformLevelSource(0);
    expect(validatePlatformLevel({ ...base, rows: base.rows.map((r) => r.replace('P', '.')) }).ok).toBe(false);
    expect(validatePlatformLevel({ ...base, rows: base.rows.map((r) => r.replace('G', '.')) }).ok).toBe(false);
    expect(validatePlatformLevel({ ...base, rows: base.rows.map((r, i) => (i === 0 ? r.slice(0, -1) + 'X' : r)) }).ok).toBe(false);
    expect(validatePlatformLevel({ ...base, rows: base.rows.map((r, i) => (i === 1 ? r.slice(0, -1) : r)) }).ok).toBe(false);
    const unsolvable = {
      id: 'bad-1',
      world: 0 as const,
      nameZh: '不可达',
      nameEn: 'Unreachable',
      parMs: 10_000,
      rows: [
        '.............',
        '........G....',
        '.............',
        '.............',
        '.............',
        '.............',
        '.......*.....',
        '.............',
        '.............',
        '....P###.....',
        '..###........',
      ].reverse(),
    };
    const v = validatePlatformLevel(unsolvable);
    expect(v.ok).toBe(false);
    expect(v.errors.some((e) => e.includes('不可达') || e.includes('终点不可达'))).toBe(true);
  });

  it('analyzePlatformLevel 对简单阶梯给出一条由起点到终点的平台路径', () => {
    const src = compilePlatformLevel({
      id: 't-1',
      world: 0,
      nameZh: '测试',
      nameEn: 'Test',
      parMs: 10_000,
      rows: 5,
      platforms: [
        { row: 0, col: 2, w: 3 },
        { row: 1, col: 5, w: 3 },
        { row: 2, col: 8, w: 3 },
        { row: 3, col: 5, w: 3 },
      ],
      stars: [[1, 6], [2, 9]],
      goal: [4, 6],
      start: [0, 2],
    });
    const parsed = parsePlatformLevel(src);
    const a = analyzePlatformLevel(parsed);
    expect(a.ok).toBe(true);
    expect(a.path[0]).toBe(parsed.start.platformId);
    expect(a.path.length).toBe(3);
    expect(parsed.stars.length).toBe(2);
    // 星星落在平台上时会自动上浮一格，不破坏平台
    expect(src.rows.some((r) => r.includes('*'))).toBe(true);
    expect(src.rows.join('').split('').filter((c) => c === '#').length).toBeGreaterThanOrEqual(11);
  });
});