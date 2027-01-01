import { describe, expect, it } from 'vitest';
import {
  AUTO_BASE,
  CLICK_GROWTH,
  CRIT_MULT,
  DAILY_SECONDS,
  MAX_CRIT,
  MAX_OFFLINE_SECONDS,
  MINE_STARS,
  RUSH_SECONDS,
  THEME_DEFS,
  UPGRADES,
  autoRate,
  buyBest,
  finishMine,
  buyUpgrade,
  canBuy,
  clickPower,
  createMine,
  critChance,
  dailyInfo,
  dailySeed,
  dailyTheme,
  fnv1a,
  hash01,
  layerGoalFor,
  layerMult,
  offlineGain,
  progressOf,
  restoreMine,
  simulateRun,
  starsFor,
  stepMine,
  tap,
  upgradeCost,
  autoPlayMine,
} from '../src/index.js';

describe('kernel-idle-mine3d · 主题与模式', () => {
  it('三主题/三模式基础状态', () => {
    const s = createMine({ mode: 'mine', theme: 'gold' });
    expect(s.mode).toBe('mine');
    expect(s.theme).toBe('gold');
    expect(s.timeLeft).toBeNull();
    expect(s.depth).toBe(1);
    expect(s.layerGoal).toBe(layerGoalFor(1));
    expect(s.finished).toBe(false);
    expect(THEME_DEFS.crystal.name).toContain('水晶');
    expect(THEME_DEFS.lava.accent.startsWith('#')).toBe(true);
  });

  it('rush 60 秒 / daily 75 秒倒计时', () => {
    expect(createMine({ mode: 'rush' }).timeLeft).toBe(RUSH_SECONDS);
    const d = createMine({ mode: 'daily', dateKey: '2026-12-30' });
    expect(d.timeLeft).toBe(DAILY_SECONDS);
    expect(d.dateKey).toBe('2026-12-30');
    expect(d.theme).toBe(dailyTheme('2026-12-30'));
    expect(d.oreMult).toBeGreaterThan(1);
  });

  it('每日矿脉由 dateKey 确定：同日期同种子，不同日期变化', () => {
    expect(dailySeed('2026-12-30')).toBe(dailySeed('2026-12-30'));
    expect(dailySeed('2026-12-30')).not.toBe(dailySeed('2026-12-31'));
    const themes = new Set<string>();
    for (let i = 1; i <= 12; i++) themes.add(dailyTheme(`2026-01-${String(i).padStart(2, '0')}`));
    expect(themes.size).toBeGreaterThan(1);
    const info = dailyInfo('2026-12-30');
    expect(info.theme).toBe(dailyTheme('2026-12-30'));
    expect(info.critBonus).toBeGreaterThan(0);
  });
});

describe('kernel-idle-mine3d · 公式与升级', () => {
  it('层数储量与倍率递增', () => {
    expect(layerGoalFor(1)).toBe(60);
    expect(layerGoalFor(2)).toBeGreaterThan(layerGoalFor(1));
    expect(layerGoalFor(10)).toBeGreaterThan(500);
    expect(layerMult(1)).toBe(1);
    expect(layerMult(2)).toBeCloseTo(1.04, 6);
    expect(layerGoalFor(0)).toBe(layerGoalFor(1));
  });

  it('升级价格按 growth 递增且为整数', () => {
    expect(upgradeCost('pick', 0)).toBe(UPGRADES.pick.baseCost);
    expect(upgradeCost('pick', 1)).toBe(Math.ceil(15 * UPGRADES.pick.growth));
    expect(Number.isInteger(upgradeCost('lamp', 7))).toBe(true);
    expect(upgradeCost('lamp', 3)).toBeGreaterThan(upgradeCost('lamp', 2));
  });

  it('点击与自动产出随升级提升，矿车全局倍率作用于两者', () => {
    const s = createMine({ mode: 'mine' });
    const p0 = clickPower(s);
    expect(p0).toBe(10);
    s.ore = 1000;
    s.upgrades.cart = 2;
    expect(clickPower(s)).toBeCloseTo(10 * 1.5, 6);
    expect(autoRate(s)).toBe(0);
    s.upgrades.miner = 3;
    expect(clickPower(s) * 1.5).toBeLessThan(s.upgrades.miner * AUTO_BASE * 1.5 * 1.5);
    s.upgrades.pick = 2;
    expect(clickPower(s)).toBeCloseTo(10 * Math.pow(CLICK_GROWTH, 2) * 1.5, 6);
  });

  it('暴击率有上限', () => {
    const s = createMine({ mode: 'mine' });
    expect(critChance(s)).toBe(0.05);
    s.upgrades.lamp = 100;
    expect(critChance(s)).toBe(MAX_CRIT);
    s.upgrades.lamp = 0;
    s.critBonus = 0.1;
    expect(critChance(s)).toBeCloseTo(0.15, 6);
  });

  it('canBuy / buyUpgrade 扣矿并升级', () => {
    const s = createMine({ mode: 'mine' });
    expect(canBuy(s, 'pick')).toBe(false);
    expect(buyUpgrade(s, 'pick')).toBe(false);
    s.ore = 40;
    expect(canBuy(s, 'pick')).toBe(true);
    expect(buyUpgrade(s, 'pick')).toBe(true);
    expect(s.upgrades.pick).toBe(1);
    expect(s.ore).toBe(25);
    expect(buyUpgrade(s, 'pick')).toBe(true);
    expect(s.upgrades.pick).toBe(2);
    expect(s.ore).toBe(25 - upgradeCost('pick', 1));
    expect(buyUpgrade(s, 'pick')).toBe(false);
    s.ore = 500;
    expect(buyBest(s)).toBe('miner');
    expect(s.upgrades.miner).toBe(1);
  });
});

describe('kernel-idle-mine3d · 点击 / 步进 / 贯通', () => {
  it('点击确定性：同种子同暴击序列，不同种子有差异', () => {
    const a = createMine({ mode: 'mine', seed: 42 });
    const b = createMine({ mode: 'mine', seed: 42 });
    const c = createMine({ mode: 'mine', seed: 99 });
    const seqA = [] as boolean[];
    const seqB = [] as boolean[];
    const seqC = [] as boolean[];
    for (let i = 0; i < 80; i++) {
      seqA.push(tap(a).crit);
      seqB.push(tap(b).crit);
      seqC.push(tap(c).crit);
    }
    expect(seqA).toEqual(seqB);
    expect(seqA.some((x) => x)).toBe(true);
    expect(seqA).not.toEqual(seqC);
    expect(a.totalOre).toBe(b.totalOre);
    expect(a.clicks).toBe(80);
  });

  it('暴击产出为 3 倍并计数', () => {
    const s = createMine({ mode: 'mine', seed: 7 });
    let crits = 0;
    for (let i = 0; i < 200; i++) {
      const beforeDepth = s.depth;
      const power = clickPower(s);
      const r = tap(s);
      if (r.crit) {
        crits += 1;
        expect(r.gain).toBe(Math.round(power * CRIT_MULT));
      } else {
        expect(r.gain).toBe(Math.round(power));
      }
      if (s.depth !== beforeDepth) continue;
    }
    expect(crits).toBe(s.crits);
    expect(crits).toBeGreaterThan(0);
    expect(s.totalOre).toBeGreaterThanOrEqual(2000);
  });

  it('填满矿脉储层后推进到下一层并发放贯通奖励', () => {
    const s = createMine({ mode: 'mine' });
    s.ore = 100000;
    s.upgrades.pick = 12;
    let depthUps = 0;
    let guard = 0;
    while (s.depth < 3 && guard < 500) {
      guard += 1;
      const r = tap(s);
      if (r.layers > 0) depthUps += r.layers;
    }
    expect(depthUps).toBeGreaterThanOrEqual(2);
    expect(s.depth).toBeGreaterThanOrEqual(3);
    expect(s.layerGoal).toBe(layerGoalFor(s.depth));
    expect(s.layerMined).toBeLessThan(s.layerGoal);
    expect(s.layersDescended).toBe(s.depth - 1);
  });

  it('stepMine 自动产出并随深度放大；rush 到点自动结算', () => {
    const s = createMine({ mode: 'rush', theme: 'lava' });
    stepMine(s, 1);
    expect(s.timeLeft).toBe(RUSH_SECONDS - 1);
    expect(s.totalOre).toBe(0);
    s.ore = 30;
    buyUpgrade(s, 'miner');
    const rate = AUTO_BASE * layerMult(1);
    stepMine(s, 0.5);
    expect(s.totalOre).toBeCloseTo(rate * 0.5, 6);
    expect(s.elapsed).toBeCloseTo(1.5, 6);
    for (let i = 0; i < 200; i++) stepMine(s, 0.5);
    expect(s.finished).toBe(true);
    expect(s.timeLeft).toBe(0);
    expect(s.result).not.toBeNull();
    expect(s.result?.mode).toBe('rush');
    expect(s.result?.theme).toBe('lava');
    // 结束后再点击无效
    const before = s.totalOre;
    expect(tap(s).gain).toBe(0);
    expect(s.totalOre).toBe(before);
  });

  it('stepMine 后台冻结期间不倒计时（dt<=0 不动作）', () => {
    const s = createMine({ mode: 'daily', dateKey: '2026-12-30' });
    const t0 = s.timeLeft;
    stepMine(s, 0);
    stepMine(s, -5);
    expect(s.timeLeft).toBe(t0);
    expect(s.elapsed).toBe(0);
  });
});

describe('kernel-idle-mine3d · 结算 / 离线 / 存档', () => {
  it('主矿洞星级按深度，冲刺/每日按总矿石', () => {
    expect(starsFor('mine', 1, 0, false)).toBe(0);
    expect(starsFor('mine', MINE_STARS[0] ?? 4, 0, true)).toBe(1);
    expect(starsFor('mine', MINE_STARS[1] ?? 9, 0, true)).toBe(2);
    expect(starsFor('mine', MINE_STARS[2] ?? 15, 0, true)).toBe(3);
    expect(starsFor('rush', 1, 100, true)).toBe(0);
    expect(starsFor('rush', 1, 70000, true)).toBe(1);
    expect(starsFor('rush', 1, 999999, true)).toBe(3);
    expect(starsFor('daily', 1, 400000, true)).toBe(1);
  });

  it('finishMine 幂等并记录 quit', () => {
    const s = createMine({ mode: 'mine' });
    tap(s);
    const r1 = finishMine(s, true);
    const r2 = finishMine(s, false);
    expect(r1).toBe(r2);
    expect(r1.quit).toBe(true);
    expect(s.finished).toBe(true);
  });

  it('主矿洞进度可序列化恢复，非法字段被夹紧', () => {
    const s = createMine({ mode: 'mine', theme: 'lava' });
    s.ore = 500;
    s.depth = 4;
    s.layerGoal = layerGoalFor(4);
    s.layerMined = 12;
    s.upgrades.miner = 3;
    s.upgrades.pick = 2;
    s.totalOre = 987;
    const p = progressOf(s);
    const back = restoreMine(p);
    expect(back.theme).toBe('lava');
    expect(back.depth).toBe(4);
    expect(back.layerGoal).toBe(layerGoalFor(4));
    expect(back.layerMined).toBe(12);
    expect(back.ore).toBe(500);
    expect(back.upgrades.miner).toBe(3);
    expect(back.finished).toBe(false);
    const dirty = restoreMine({ ...p, depth: -3, layerMined: 99999, upgrades: { ...p.upgrades, miner: -2 } });
    expect(dirty.depth).toBe(1);
    expect(dirty.layerMined).toBeLessThan(dirty.layerGoal);
    expect(dirty.upgrades.miner).toBe(0);
  });

  it('离线收益：按自动产率线性产出，上限 8 小时', () => {
    const s = createMine({ mode: 'mine', theme: 'gold' });
    s.ore = 30;
    buyUpgrade(s, 'miner');
    const p = progressOf(s);
    const rate = AUTO_BASE;
    const g = offlineGain(p, 3600);
    expect(g.rate).toBeCloseTo(rate, 6);
    expect(g.ore).toBe(Math.floor(rate * 3600));
    expect(g.capped).toBe(false);
    const capped = offlineGain(p, MAX_OFFLINE_SECONDS + 5000);
    expect(capped.capped).toBe(true);
    expect(capped.seconds).toBe(MAX_OFFLINE_SECONDS);
    expect(capped.ore).toBe(Math.floor(rate * MAX_OFFLINE_SECONDS));
    expect(offlineGain(p, -10).ore).toBe(0);
    const noMiner = offlineGain(progressOf(createMine({ mode: 'mine' })), 3600);
    expect(noMiner.ore).toBe(0);
  });
});

describe('kernel-idle-mine3d · 自动托管与三星可达性', () => {
  it('fnv1a / hash01 稳定且落在 [0,1)', () => {
    expect(fnv1a('abc')).toBe(fnv1a('abc'));
    expect(fnv1a('abc')).not.toBe(fnv1a('abd'));
    for (let i = 0; i < 50; i++) {
      const v = hash01(fnv1a('seed'), i);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('rush / daily 自动托管可结算，三星可达', () => {
    const rush = simulateRun('rush', 'crystal');
    const daily = simulateRun('daily', 'gold', '2026-12-30');
    // eslint-disable-next-line no-console
    console.log('[sim] rush', rush.score, rush.stars, 'daily', daily.score, daily.stars);
    expect(rush.stars).toBeGreaterThanOrEqual(2);
    expect(daily.stars).toBeGreaterThanOrEqual(2);
    expect(rush.duration).toBeLessThanOrEqual(RUSH_SECONDS + 1);
    expect(daily.duration).toBeLessThanOrEqual(DAILY_SECONDS + 1);
  });

  it('主矿洞自动托管 60 秒至少到 3 层', () => {
    const s = createMine({ mode: 'mine', theme: 'crystal' });
    autoPlayMine(s, 60);
    // eslint-disable-next-line no-console
    console.log('[sim] mine 60s depth', s.depth, 'total', Math.floor(s.totalOre), 'upgrades', JSON.stringify(s.upgrades));
    expect(s.depth).toBeGreaterThanOrEqual(8);
    expect(s.finished).toBe(false);
  });
});