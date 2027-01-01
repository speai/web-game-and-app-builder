import { describe, expect, it } from 'vitest';
import {
  DAILY_SECONDS,
  FIND_BASE,
  HINT_COOLDOWN,
  HINT_PENALTY,
  HINT_SHOW,
  HINTS_MAX,
  HIDDEN_MODES,
  HIDDEN_SCENES,
  ITEM_DEFS,
  MODE_DEFS,
  SCENE_DEFS,
  SPEED_MAX,
  STAR_THRESHOLDS,
  TIMED_SECONDS,
  WRONG_PENALTY_SCORE,
  WRONG_PENALTY_TIME,
  ZEN_TARGETS,
  createHidden,
  dailyInfo,
  dailySeed,
  findItem,
  finishHidden,
  fnv1a,
  foundCount,
  hash01,
  itemDef,
  perfectRun,
  remainingTargets,
  sceneItems,
  shuffle,
  simulateHidden,
  starsForScore,
  stepHidden,
  tapMiss,
  useHint,
} from '../src/index.js';

describe('kernel-hidden3d · 目录与定义', () => {
  it('三场景各有 10 件唯一物品，物品 id 全局唯一', () => {
    expect(HIDDEN_SCENES).toEqual(['attic', 'toys', 'sub']);
    expect(ITEM_DEFS.length).toBe(30);
    expect(new Set(ITEM_DEFS.map((d) => d.id)).size).toBe(30);
    for (const s of HIDDEN_SCENES) {
      expect(sceneItems(s).length).toBe(10);
      expect(SCENE_DEFS[s].name.length).toBeGreaterThan(1);
    }
    expect(itemDef('owl')?.scene).toBe('attic');
    expect(itemDef('nope')).toBeUndefined();
  });

  it('三模式规则：限时 90s / 7 件，悠闲无时限 / 10 件，每日 75s / 1.2 倍', () => {
    expect(HIDDEN_MODES).toEqual(['timed', 'zen', 'daily']);
    expect(MODE_DEFS.timed.seconds).toBe(TIMED_SECONDS);
    expect(MODE_DEFS.timed.targetCount).toBe(7);
    expect(MODE_DEFS.zen.seconds).toBe(0);
    expect(MODE_DEFS.zen.targetCount).toBe(ZEN_TARGETS);
    expect(MODE_DEFS.daily.seconds).toBe(DAILY_SECONDS);
    expect(MODE_DEFS.daily.scoreMult).toBeCloseTo(1.2, 5);
  });
});

describe('kernel-hidden3d · 哈希 / 洗牌 / 每日', () => {
  it('fnv1a 与 hash01 稳定且确定', () => {
    expect(fnv1a('hidden3d')).toBe(fnv1a('hidden3d'));
    expect(fnv1a('a')).not.toBe(fnv1a('b'));
    const a = hash01(12345);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(1);
    expect(hash01(12345)).toBe(a);
  });

  it('shuffle 不修改入参、结果稳定且是原数组的排列', () => {
    const src = [1, 2, 3, 4, 5, 6, 7];
    const a = shuffle(src, 99);
    expect(src).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(shuffle(src, 99)).toEqual(a);
    expect([...a].sort((x, y) => x - y)).toEqual(src);
  });

  it('每日清单由日期键唯一确定：同一天一致、不同天可能变化、7 件均属当日场景', () => {
    const a = dailyInfo('2026-12-30');
    const b = dailyInfo('2026-12-30');
    expect(a).toEqual(b);
    expect(a.seed).toBe(dailySeed('2026-12-30'));
    expect(a.itemIds.length).toBe(7);
    expect(new Set(a.itemIds).size).toBe(7);
    for (const id of a.itemIds) expect(itemDef(id)?.scene).toBe(a.scene);
    const scenes = new Set(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'].map((d) => dailyInfo(d).scene));
    expect(scenes.size).toBeGreaterThan(1);
  });
});

describe('kernel-hidden3d · 创建对局', () => {
  it('限时模式 7 件、90 秒、提示 3 次', () => {
    const s = createHidden('timed', 'attic', { seed: 7 });
    expect(s.targets.length).toBe(7);
    expect(new Set(s.targets.map((t) => t.id)).size).toBe(7);
    for (const t of s.targets) expect(itemDef(t.id)?.scene).toBe('attic');
    expect(s.timeLimit).toBe(90);
    expect(s.timeLeft).toBe(90);
    expect(s.hintsLeft).toBe(HINTS_MAX);
    expect(s.score).toBe(0);
    expect(s.finished).toBe(false);
  });

  it('悠闲模式 10 件且无倒计时', () => {
    const s = createHidden('zen', 'sub');
    expect(s.targets.length).toBe(10);
    expect(s.timeLimit).toBe(0);
    expect(s.timeLeft).toBe(0);
    stepHidden(s, 500);
    expect(s.finished).toBe(false);
    expect(s.elapsed).toBe(500);
  });

  it('每日模式忽略传入场景，按日期确定场景与清单', () => {
    const info = dailyInfo('2026-12-30');
    const s = createHidden('daily', 'attic', { dateKey: '2026-12-30' });
    expect(s.scene).toBe(info.scene);
    expect(s.targets.map((t) => t.id)).toEqual(info.itemIds);
    expect(s.timeLimit).toBe(75);
    expect(s.scoreMult).toBeCloseTo(1.2, 5);
    expect(s.dateKey).toBe('2026-12-30');
  });

  it('同 seed 生成相同清单，不同 seed 通常不同', () => {
    const a = createHidden('timed', 'toys', { seed: 42 }).targets.map((t) => t.id);
    const b = createHidden('timed', 'toys', { seed: 42 }).targets.map((t) => t.id);
    expect(a).toEqual(b);
    const c = createHidden('timed', 'toys', { seed: 43 }).targets.map((t) => t.id);
    expect(c).not.toEqual(a);
  });
});

describe('kernel-hidden3d · 找物 / 误点 / 计分', () => {
  it('第一件命中：100 基础 + 速度奖励（满速 30），连击从 0 起', () => {
    const s = createHidden('timed', 'attic', { seed: 1 });
    const id = s.targets[0]!.id;
    const out = findItem(s, id);
    expect(out.ok).toBe(true);
    expect(out.hit).toBe('found');
    expect(out.speed).toBe(SPEED_MAX);
    expect(out.streak).toBe(0);
    expect(out.points).toBe(FIND_BASE + SPEED_MAX);
    expect(s.score).toBe(130);
    expect(s.combo).toBe(1);
  });

  it('连击叠加：第 2 件 +25、第 3 件 +50，上限 +100', () => {
    const s = createHidden('timed', 'toys', { seed: 3 });
    const ids = s.targets.map((t) => t.id);
    findItem(s, ids[0]!);
    expect(findItem(s, ids[1]!).streak).toBe(25);
    expect(findItem(s, ids[2]!).streak).toBe(50);
    expect(findItem(s, ids[3]!).streak).toBe(75);
    expect(findItem(s, ids[4]!).streak).toBe(100);
    expect(findItem(s, ids[5]!).streak).toBe(100);
    expect(s.maxCombo).toBe(6);
  });

  it('速度奖励随时间间隔衰减，30 秒后为 0', () => {
    const s = createHidden('zen', 'attic');
    stepHidden(s, 10);
    expect(findItem(s, s.targets[0]!.id).speed).toBe(20);
    stepHidden(s, 40);
    expect(findItem(s, s.targets[1]!.id).speed).toBe(0);
  });

  it('非清单物品计为误点：扣 40 分并扣 3 秒，连击清零', () => {
    const s = createHidden('timed', 'attic', { seed: 5 });
    findItem(s, s.targets[0]!.id);
    findItem(s, s.targets[1]!.id);
    expect(s.combo).toBe(2);
    const before = s.score;
    const t0 = s.timeLeft;
    const out = findItem(s, 'teddy'); // 玩具店物品，不在阁楼清单
    expect(out.ok).toBe(true);
    expect(out.hit).toBe('wrong');
    expect(s.score).toBe(Math.max(0, before - WRONG_PENALTY_SCORE));
    expect(s.timeLeft).toBe(t0 - WRONG_PENALTY_TIME);
    expect(s.combo).toBe(0);
    expect(s.misses).toBe(1);
  });

  it('空指针（点击背景）同样计误点', () => {
    const s = createHidden('timed', 'sub');
    const out = findItem(s, null);
    expect(out.hit).toBe('wrong');
    expect(s.misses).toBe(1);
  });

  it('已找到的物品再次点击返回 duplicate，不扣分不扣时', () => {
    const s = createHidden('timed', 'sub', { seed: 9 });
    const id = s.targets[0]!.id;
    findItem(s, id);
    const score = s.score;
    const time = s.timeLeft;
    const out = findItem(s, id);
    expect(out.ok).toBe(false);
    expect(out.hit).toBe('duplicate');
    expect(s.score).toBe(score);
    expect(s.timeLeft).toBe(time);
    expect(s.misses).toBe(0);
  });

  it('找齐全部目标即通关：won=true、complete、星级随分数', () => {
    const s = createHidden('timed', 'attic', { seed: 11 });
    for (const t of s.targets) stepHidden(s, 0.5);
    // 控制时间：每次间隔 1 秒
    const ids = s.targets.map((t) => t.id);
    let last: ReturnType<typeof findItem> | null = null;
    for (const id of ids) last = findItem(s, id);
    expect(last?.finished).toBe(true);
    expect(s.finished).toBe(true);
    expect(s.result?.reason).toBe('complete');
    expect(s.result?.won).toBe(true);
    expect(s.result?.found).toBe(7);
    expect(s.result?.stars).toBe(3);
    expect(remainingTargets(s).length).toBe(0);
  });

  it('倒计时归零自动超时结算：won=false，剩余清单完整列出', () => {
    const s = createHidden('timed', 'toys', { seed: 2 });
    findItem(s, s.targets[0]!.id);
    const out = stepHidden(s, 90);
    expect(out.timeUp).toBe(true);
    expect(s.finished).toBe(true);
    expect(s.result?.reason).toBe('timeout');
    expect(s.result?.won).toBe(false);
    expect(s.result?.found).toBe(1);
    expect(s.result?.remaining.length).toBe(6);
    expect(findItem(s, s.targets[1]!.id).hit).toBe('inactive');
  });

  it('误点扣时导致倒计时归零会立即超时结算', () => {
    const s = createHidden('timed', 'attic', { seed: 4 });
    s.timeLeft = 2;
    const out = tapMiss(s);
    expect(out.finished).toBe(true);
    expect(s.result?.reason).toBe('timeout');
    expect(s.timeLeft).toBe(0);
  });

  it('主动 quit 结算给 0 星', () => {
    const s = createHidden('timed', 'attic', { seed: 4 });
    findItem(s, s.targets[0]!.id);
    const r = finishHidden(s, 'quit');
    expect(r.stars).toBe(0);
    expect(r.reason).toBe('quit');
    expect(r.score).toBeGreaterThan(0);
  });
});

describe('kernel-hidden3d · 提示与冷却', () => {
  it('提示高亮第一件未找到目标：扣 30 分、展示 3 秒、冷却 12 秒、次数 -1', () => {
    const s = createHidden('timed', 'attic', { seed: 20 });
    findItem(s, s.targets[0]!.id);
    const score = s.score;
    const out = useHint(s);
    expect(out.ok).toBe(true);
    expect(out.targetId).toBe(s.targets[1]!.id);
    expect(out.cooldown).toBe(HINT_COOLDOWN);
    expect(s.hintShow).toBe(HINT_SHOW);
    expect(s.hintsLeft).toBe(HINTS_MAX - 1);
    expect(s.hintsUsed).toBe(1);
    expect(s.score).toBe(Math.max(0, score - HINT_PENALTY));
    expect(s.combo).toBe(0);
  });

  it('冷却期间提示被拒绝并返回剩余冷却', () => {
    const s = createHidden('zen', 'attic');
    expect(useHint(s).ok).toBe(true);
    const deny = useHint(s);
    expect(deny.ok).toBe(false);
    expect(deny.reason).toBe('cooldown');
    expect(deny.cooldown).toBe(HINT_COOLDOWN);
    stepHidden(s, 5);
    expect(useHint(s).ok).toBe(false);
    stepHidden(s, HINT_COOLDOWN);
    expect(useHint(s).ok).toBe(true);
  });

  it('提示展示 3 秒后自动熄灭，期间找到目标立即熄灭', () => {
    const s = createHidden('zen', 'toys');
    const out = useHint(s);
    expect(s.hintTargetId).toBe(out.targetId);
    const st = stepHidden(s, HINT_SHOW);
    expect(st.hintExpired).toBe(true);
    expect(s.hintTargetId).toBeNull();

    stepHidden(s, HINT_COOLDOWN);
    const out2 = useHint(s);
    expect(s.hintTargetId).toBe(out2.targetId);
    findItem(s, out2.targetId);
    expect(s.hintTargetId).toBeNull();
    expect(s.hintShow).toBe(0);
  });

  it('每局最多 3 次提示，用尽后 empty', () => {
    const s = createHidden('zen', 'sub');
    for (let i = 0; i < HINTS_MAX; i += 1) {
      expect(useHint(s).ok).toBe(true);
      stepHidden(s, HINT_COOLDOWN);
    }
    const out = useHint(s);
    expect(out.ok).toBe(false);
    expect(out.reason).toBe('empty');
    expect(s.hintsUsed).toBe(HINTS_MAX);
  });
});

describe('kernel-hidden3d · 星级 / 模拟', () => {
  it('星级阈值逐模式严格递增，starsForScore 边界正确', () => {
    for (const m of HIDDEN_MODES) {
      const [a, b, c] = STAR_THRESHOLDS[m];
      expect(a).toBeLessThan(b);
      expect(b).toBeLessThan(c);
      expect(starsForScore(m, 0)).toBe(0);
      expect(starsForScore(m, a - 1)).toBe(0);
      expect(starsForScore(m, a)).toBe(1);
      expect(starsForScore(m, b)).toBe(2);
      expect(starsForScore(m, c)).toBe(3);
      expect(starsForScore(m, c * 10)).toBe(3);
    }
  });

  it('完美模拟：限时 / 悠闲 / 每日都能 3 星通关', () => {
    const timed = simulateHidden('timed', 'attic', { seed: 20261230 });
    expect(timed.won).toBe(true);
    expect(timed.stars).toBe(3);
    expect(timed.found).toBe(7);
    expect(timed.misses).toBe(0);

    const zen = simulateHidden('zen', 'toys');
    expect(zen.won).toBe(true);
    expect(zen.stars).toBe(3);
    expect(zen.found).toBe(10);
    expect(zen.elapsed).toBe(10);

    const daily = simulateHidden('daily', 'attic', { dateKey: '2026-12-30' });
    expect(daily.won).toBe(true);
    expect(daily.stars).toBe(3);
    expect(daily.found).toBe(7);
    expect(daily.dateKey).toBe('2026-12-30');
    expect(daily.score).toBe(1625);
  });

  it('perfectRun 判定：无误点无提示且找齐', () => {
    const s = createHidden('zen', 'attic');
    for (const t of s.targets) findItem(s, t.id);
    expect(perfectRun(s)).toBe(true);
    const s2 = createHidden('zen', 'attic');
    useHint(s2);
    for (const t of s2.targets) findItem(s2, t.id);
    expect(perfectRun(s2)).toBe(false);
  });

  it('结算幂等：再次 finishHidden 返回同一结果', () => {
    const s = createHidden('timed', 'attic', { seed: 8 });
    const a = finishHidden(s, 'timeout');
    const b = finishHidden(s, 'complete');
    expect(b).toBe(a);
    expect(s.score).toBe(0);
    expect(foundCount(s)).toBe(0);
  });
});