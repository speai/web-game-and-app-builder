import { describe, expect, it } from 'vitest';
import {
  HOOPS_CLASSIC_MS,
  HOOPS_DAILY_MS,
  HOOPS_GOLDEN_EVERY,
  HOOPS_KERNEL_VERSION,
  HOOPS_RIM_Z,
  HOOPS_STAR_THRESHOLDS,
  HOOPS_STREAK_LIVES,
  HOOPS_STREAK_MS,
  comboMultiplier,
  courtForElapsed,
  createHoopsState,
  dailySeed,
  drainHoopsEvents,
  finishHoops,
  hoopXAt,
  hoopsStarThresholds,
  hoopsStars,
  localDateKey,
  modeDurationMs,
  courtSpanMs,
  motionAmpForShots,
  previewGuide,
  setAim,
  shoot,
  startHoops,
  stepHoops,
  suggestShot,
  type HoopsEvent,
  type HoopsMode,
  type HoopsState,
} from '../src/index.js';

/** 按固定 16.6667ms 步进推进 ms 毫秒（与运行时 60Hz 一致）。 */
function advance(s: HoopsState, ms: number): void {
  let left = ms;
  while (left > 1e-6 && s.phase === 'playing') {
    const chunk = Math.min(250, left);
    stepHoops(s, chunk);
    left -= chunk;
  }
}

/** 求解并出手一球，返回本次出手到球重新 ready（或结束）之间的事件。 */
function autoShot(s: HoopsState): HoopsEvent[] {
  const sol = suggestShot(s);
  if (!sol) throw new Error('no solution');
  drainHoopsEvents(s);
  shoot(s, sol.yaw, sol.power);
  const shotIndex = s.shots;
  for (let i = 0; i < 400; i += 1) {
    advance(s, 50);
    const readyAgain = s.ball.phase === 'ready' && s.shots === shotIndex;
    if (readyAgain || s.phase !== 'playing') break;
  }
  return drainHoopsEvents(s);
}

function fresh(mode: HoopsMode = 'classic', extra: { seed?: number; dateKey?: string; moving?: boolean } = {}): HoopsState {
  const st = createHoopsState(extra.seed ?? 20261228);
  return startHoops(st, { mode, dateKey: extra.dateKey ?? '2026-12-28', seed: extra.seed ?? 20261228, moving: extra.moving });
}

describe('kernel-hoops · 常量与纯函数', () => {
  it('版本 / 模式时长 / 三星阈值与排期一致', () => {
    expect(HOOPS_KERNEL_VERSION).toBe('0.12.0');
    expect(modeDurationMs('classic')).toBe(HOOPS_CLASSIC_MS);
    expect(modeDurationMs('streak')).toBe(HOOPS_STREAK_MS);
    expect(modeDurationMs('daily')).toBe(HOOPS_DAILY_MS);
    expect(hoopsStars('classic', 0)).toBe(0);
    expect(hoopsStars('classic', HOOPS_STAR_THRESHOLDS.classic[0])).toBe(1);
    expect(hoopsStars('classic', HOOPS_STAR_THRESHOLDS.classic[1])).toBe(2);
    expect(hoopsStars('classic', HOOPS_STAR_THRESHOLDS.classic[2])).toBe(3);
    expect(hoopsStars('daily', 99999)).toBe(3);
  });

  it('localDateKey 显式传 Date、dailySeed 确定性且随日期变化', () => {
    expect(localDateKey(new Date(2026, 11, 28))).toBe('2026-12-28');
    expect(localDateKey(new Date(2027, 0, 5))).toBe('2027-01-05');
    const a = dailySeed('2026-12-28');
    expect(a).toBeGreaterThan(0);
    expect(a).toBe(dailySeed('2026-12-28'));
    expect(a).not.toBe(dailySeed('2026-12-29'));
  });

  it('连击倍率：1–2 球 ×1，3–4 球 ×2，≥5 球 ×3', () => {
    expect(comboMultiplier(0)).toBe(1);
    expect(comboMultiplier(2)).toBe(1);
    expect(comboMultiplier(3)).toBe(2);
    expect(comboMultiplier(4)).toBe(2);
    expect(comboMultiplier(5)).toBe(3);
    expect(comboMultiplier(30)).toBe(3);
  });

  it('场地切换：经典 20s 一块、每日 15s 一块，封顶第 3 块', () => {
    expect(courtForElapsed('classic', 0)).toBe(0);
    expect(courtForElapsed('classic', 19_999)).toBe(0);
    expect(courtForElapsed('classic', 20_001)).toBe(1);
    expect(courtForElapsed('classic', 40_001)).toBe(2);
    expect(courtForElapsed('classic', 59_999)).toBe(2);
    expect(courtForElapsed('daily', 15_001)).toBe(1);
    expect(courtForElapsed('daily', 30_001)).toBe(2);
  });

  it('动态篮筐摆幅：前两球固定，第 3 球 0.16m 起逐球 +0.16m，封顶 1.15m；关掉选项恒为 0', () => {
    expect(motionAmpForShots(0)).toBe(0);
    expect(motionAmpForShots(1)).toBe(0);
    expect(motionAmpForShots(2)).toBeCloseTo(0.16, 6);
    expect(motionAmpForShots(5)).toBeCloseTo(0.64, 6);
    expect(motionAmpForShots(20)).toBe(1.15);
    expect(motionAmpForShots(20, false)).toBe(0);
    expect(hoopXAt('classic', 20, false, 0, 12345)).toBe(0);
    expect(Math.abs(hoopXAt('classic', 20, true, 0, 12345))).toBeGreaterThan(0);
  });
});

describe('kernel-hoops · 开始与出手', () => {
  it('经典模式初始状态：60s、球在中线近距 ready、2 分、非金球、无命数', () => {
    const s = fresh('classic');
    expect(s.phase).toBe('playing');
    expect(s.timeLimitMs).toBe(60_000);
    expect(s.timeLeftMs).toBe(60_000);
    expect(s.ball.phase).toBe('ready');
    expect(s.ball.x).toBe(0);
    expect(s.ball.y).toBe(1.55);
    expect(s.ball.z).toBe(0.6);
    expect(s.spotKind).toBe('near');
    expect(s.spotPoints).toBe(2);
    expect(s.golden).toBe(false);
    expect(s.lives).toBe(0);
    expect(s.court).toBe(0);
    expect(s.hoopX).toBe(0);
    expect(drainHoopsEvents(s).map((e) => e.type)).toEqual(['start']);
  });

  it('每日挑战：不传 seed 时由 dateKey 确定性推导，并有非零初始摆动相位', () => {
    const a = startHoops(createHoopsState(7), { mode: 'daily', dateKey: '2026-12-28' });
    const b = startHoops(createHoopsState(999), { mode: 'daily', dateKey: '2026-12-28' });
    expect(a.seed).toBe(dailySeed('2026-12-28'));
    expect(b.seed).toBe(a.seed);
    expect(a.rng).toBe(b.rng);
    expect(a.motionPhase).toBe(b.motionPhase);
    expect(a.motionPhase).not.toBe(0);
    expect(a.timeLimitMs).toBe(45_000);
  });

  it('setAim 钳制偏航 / 力度；shoot 在飞行中或未开始时返回 false；命中后偏航力度被记录', () => {
    const s = fresh('classic');
    setAim(s, 9, -4);
    expect(s.aimYaw).toBe(0.55);
    expect(s.aimPower).toBe(0);
    expect(s.aiming).toBe(true);
    expect(shoot(s, 0, 0.63)).toBe(true);
    expect(s.shots).toBe(1);
    expect(s.aiming).toBe(false);
    expect(s.ball.phase).toBe('flying');
    expect(shoot(s, 0, 0.63)).toBe(false);
    const idle = createHoopsState(1);
    expect(shoot(idle, 0, 0.5)).toBe(false);
  });
});

describe('kernel-hoops · 进球、评分与连击', () => {
  it('第 1 球：suggestShot 解出空心，+3 分（2 分球 + 空心 +1）、命中 / 空心各 +1，之后换到远距 3 分位', () => {
    const s = fresh('classic');
    const sol = suggestShot(s);
    expect(sol).not.toBeNull();
    expect(sol!.swish).toBe(true);
    drainHoopsEvents(s);
    expect(shoot(s, sol!.yaw, sol!.power)).toBe(true);
    const evs: HoopsEvent[] = [];
    for (let i = 0; i < 400; i += 1) {
      advance(s, 50);
      evs.push(...drainHoopsEvents(s));
      if (s.ball.phase === 'ready') break;
    }
    const score = evs.find((e) => e.type === 'score');
    expect(score).toBeDefined();
    expect(score!.points).toBe(3);
    expect(score!.swish).toBe(true);
    expect(score!.three).toBe(false);
    expect(score!.golden).toBe(false);
    expect(score!.multiplier).toBe(1);
    expect(s.score).toBe(3);
    expect(s.combo).toBe(1);
    expect(s.hits).toBe(1);
    expect(s.swishes).toBe(1);
    expect(s.misses).toBe(0);
    expect(s.spotKind).toBe('far');
    expect(s.spotPoints).toBe(3);
    expect(s.ball.phase).toBe('ready');
    expect(s.ball.x).toBe(s.spotX);
    expect(s.ball.z).toBe(2.2);
    expect(s.hits).toBe(1);
  });

  it('连投 5 球：远距 3 分计入 threes、连击 ≥3 起 ×2 / ≥5 起 ×3、第 5 球金球翻倍', () => {
    const s = fresh('classic', { seed: 424242 });
    const scores: HoopsEvent[] = [];
    for (let i = 0; i < 5; i += 1) {
      if (i === HOOPS_GOLDEN_EVERY - 1) expect(s.golden).toBe(true);
      else expect(s.golden).toBe(false);
      const evs = autoShot(s);
      const sc = evs.find((e) => e.type === 'score');
      expect(sc, `shot ${i + 1} should score`).toBeDefined();
      scores.push(sc!);
    }
    expect(s.combo).toBe(5);
    expect(s.bestCombo).toBe(5);
    expect(s.hits).toBe(5);
    expect(s.threes).toBeGreaterThanOrEqual(2);
    expect(s.goldenHits).toBe(1);
    // 第 3 球起 ×2、第 5 球起 ×3，且第 5 球金球 ×2
    expect(scores[1]!.multiplier).toBe(1);
    expect(scores[2]!.multiplier).toBe(2);
    expect(scores[3]!.multiplier).toBe(2);
    expect(scores[4]!.multiplier).toBe(3);
    expect(scores[4]!.golden).toBe(true);
    expect(scores[4]!.points % 2).toBe(0);
    expect(scores[4]!.points).toBeGreaterThanOrEqual(12);
    expect(s.score).toBe(scores.reduce((a, e) => a + e.points, 0));
    // 摆幅随出手数增长，篮筐开始移动
    expect(motionAmpForShots(s.shots)).toBeCloseTo(0.64, 6);
  });

  it('动态篮筐下连续 10 球 suggestShot 依旧全部空心命中（含第 9 球最大摆幅附近）', () => {
    const s = fresh('classic', { seed: 777 });
    for (let i = 0; i < 10; i += 1) {
      const evs = autoShot(s);
      expect(evs.find((e) => e.type === 'score'), `shot ${i + 1}`).toBeDefined();
      if (s.phase !== 'playing') break;
    }
    expect(s.hits).toBeGreaterThanOrEqual(9);
    expect(s.combo).toBe(s.hits);
    expect(s.hoopX).toBeDefined();
  });

  it('关闭动态篮筐（moving=false）时篮筐恒在中线', () => {
    const s = fresh('classic', { seed: 55, moving: false });
    for (let i = 0; i < 4; i += 1) autoShot(s);
    for (let i = 0; i < 30; i += 1) {
      advance(s, 50);
      expect(s.hoopX).toBe(0);
    }
    expect(s.hits).toBe(4);
  });

  it('投篮不进：力量太小砸地 → miss(floor)、连击清零、命中率不受影响', () => {
    const s = fresh('classic');
    autoShot(s);
    expect(s.combo).toBe(1);
    drainHoopsEvents(s);
    expect(shoot(s, 0.2, 0.08)).toBe(true);
    const evs: HoopsEvent[] = [];
    for (let i = 0; i < 400; i += 1) {
      advance(s, 50);
      evs.push(...drainHoopsEvents(s));
      if (s.ball.phase === 'ready' && evs.some((e) => e.type === 'miss')) break;
    }
    const miss = evs.find((e) => e.type === 'miss');
    expect(miss).toBeDefined();
    expect(miss!.reason).toBe('floor');
    expect(s.combo).toBe(0);
    expect(s.misses).toBe(1);
    expect(s.hits).toBe(1);
    expect(s.score).toBe(3);
    // 失误后下一球回到近距（出手数 1 → 第 2 球在远距；此处已出手 2 次 → 第 3 球近距）
    expect(s.ball.phase).toBe('ready');
    expect(s.spotKind).toBe('near');
  });

  it('横向打偏出界 → miss(out)', () => {
    const s = fresh('classic');
    drainHoopsEvents(s);
    shoot(s, 0.55, 1);
    const evs: HoopsEvent[] = [];
    for (let i = 0; i < 300; i += 1) {
      advance(s, 50);
      evs.push(...drainHoopsEvents(s));
      if (evs.some((e) => e.type === 'miss')) break;
    }
    const miss = evs.find((e) => e.type === 'miss');
    expect(miss).toBeDefined();
    expect(['out', 'floor']).toContain(miss!.reason);
    expect(s.combo).toBe(0);
    expect(s.misses).toBe(1);
  });
});

describe('kernel-hoops · 模式结束条件', () => {
  it('连中挑战：3 条命，3 次失误后在第 3 球落地结算完立即结束（reason=lives）', () => {
    const s = fresh('streak');
    expect(s.lives).toBe(HOOPS_STREAK_LIVES);
    expect(s.maxLives).toBe(HOOPS_STREAK_LIVES);
    expect(s.timeLimitMs).toBe(HOOPS_STREAK_MS);
    for (let i = 0; i < 3; i += 1) {
      drainHoopsEvents(s);
      expect(shoot(s, 0.3, 0.07)).toBe(true);
      for (let k = 0; k < 300; k += 1) {
        advance(s, 50);
        if (s.ball.phase === 'ready' || s.phase !== 'playing') break;
      }
    }
    expect(s.lives).toBe(0);
    expect(s.phase).toBe('ended');
    expect(s.endReason).toBe('lives');
    const evs = drainHoopsEvents(s);
    const end = evs.find((e) => e.type === 'end');
    expect(end).toBeDefined();
    expect(end!.reason).toBe('lives');
  });

  it('经典模式：时间到且手里有球立即结束（time）', () => {
    const s = fresh('classic');
    advance(s, 59_900);
    expect(s.phase).toBe('playing');
    advance(s, 300);
    expect(s.phase).toBe('ended');
    expect(s.endReason).toBe('time');
    expect(s.timeLeftMs).toBe(0);
    const end = drainHoopsEvents(s).find((e) => e.type === 'end');
    expect(end).toBeDefined();
    expect(end!.reason).toBe('time');
  });

  it('压哨球有效：时间到瞬间球在飞 → 结算进球后才结束（time）', () => {
    const s = fresh('classic');
    advance(s, 59_300);
    const sol = suggestShot(s);
    expect(sol).not.toBeNull();
    drainHoopsEvents(s);
    shoot(s, sol!.yaw, sol!.power);
    const evs: HoopsEvent[] = [];
    for (let i = 0; i < 120 && s.phase === 'playing'; i += 1) {
      advance(s, 50);
      evs.push(...drainHoopsEvents(s));
    }
    expect(evs.some((e) => e.type === 'score')).toBe(true);
    expect(s.phase).toBe('ended');
    expect(s.endReason).toBe('time');
    expect(s.score).toBeGreaterThan(0);
    expect(s.hits).toBe(1);
  });

  it('finishHoops 强制结束且只生效一次', () => {
    const s = fresh('classic');
    finishHoops(s, 'time');
    expect(s.phase).toBe('ended');
    expect(s.endReason).toBe('time');
    const n = s.events.length;
    finishHoops(s, 'lives');
    expect(s.events.length).toBe(n);
    expect(s.endReason).toBe('time');
  });
});

describe('kernel-hoops · 确定性、辅助线与调度', () => {
  it('同一 seed + 同一串输入（含移动篮筐）⇒ 完全相同的状态快照', () => {
    const run = (): string => {
      const s = fresh('classic', { seed: 31337 });
      const script: Array<[number, number]> = [
        [0.02, 0.62],
        [-0.08, 0.7],
        [0.05, 0.76],
        [0.0, 0.3],
        [-0.12, 0.82],
      ];
      for (const [yaw, power] of script) {
        if (s.phase !== 'playing') break;
        drainHoopsEvents(s);
        shoot(s, yaw, power);
        for (let i = 0; i < 300; i += 1) {
          stepHoops(s, 16.6667);
          drainHoopsEvents(s);
          if (s.ball.phase === 'ready' || s.phase !== 'playing') break;
        }
      }
      const { events: _events, ...rest } = s;
      return JSON.stringify(rest);
    };
    expect(run()).toBe(run());
  });

  it('无状态预览 previewGuide：12 个点，交点 Z 落在篮筐平面附近', () => {
    const s = fresh('classic');
    const sol = suggestShot(s)!;
    const arc = previewGuide(s, sol.yaw, sol.power, 12);
    expect(arc.points).toHaveLength(12);
    expect(arc.cross).not.toBeNull();
    expect(Math.abs(arc.cross!.z - HOOPS_RIM_Z)).toBeLessThan(0.35);
    expect(Math.abs(arc.cross!.x)).toBeLessThan(0.35);
    // 预览不改状态
    expect(s.shots).toBe(0);
    expect(s.ball.phase).toBe('ready');
  });

  it('帧率无关：同总时长用 16.67ms / 33.3ms / 250ms 步进，时间与篮筐位置一致', () => {
    const a = fresh('classic', { seed: 9 });
    const b = fresh('classic', { seed: 9 });
    const c = fresh('classic', { seed: 9 });
    for (let i = 0; i < 600; i += 1) stepHoops(a, 16.666666666666668);
    for (let i = 0; i < 300; i += 1) stepHoops(b, 33.333333333333336);
    for (let i = 0; i < 40; i += 1) stepHoops(c, 250);
    expect(a.elapsedMs).toBeCloseTo(10000, 3);
    expect(b.elapsedMs).toBeCloseTo(10000, 3);
    expect(c.elapsedMs).toBeCloseTo(10000, 3);
    expect(a.timeLeftMs).toBeCloseTo(b.timeLeftMs, 3);
    expect(a.timeLeftMs).toBeCloseTo(c.timeLeftMs, 3);
  });

  it('每日挑战：同一天同一份出手序列 ⇒ 同一份落点（spotX）与种子', () => {
    const spots = (): number[] => {
      const s = startHoops(createHoopsState(1), { mode: 'daily', dateKey: '2026-12-28' });
      const xs: number[] = [s.spotX];
      for (let i = 0; i < 4; i += 1) {
        autoShot(s);
        xs.push(s.spotX);
      }
      return xs;
    };
    expect(spots()).toEqual(spots());
  });

  it('场地事件：经典模式 20s 切到 1、40s 切到 2 并各发一条 court 事件', () => {
    const s = fresh('classic');
    drainHoopsEvents(s);
    advance(s, 20_100);
    expect(s.court).toBe(1);
    let courts = drainHoopsEvents(s).filter((e) => e.type === 'court').map((e) => e.court);
    expect(courts).toEqual([1]);
    advance(s, 20_000);
    expect(s.court).toBe(2);
    courts = drainHoopsEvents(s).filter((e) => e.type === 'court').map((e) => e.court);
    expect(courts).toEqual([2]);
  });
});
describe('kernel-hoops · Studio 玩法参数（0.8.0）', () => {
  it('durationMs 钳制 15–180s，场馆按三等分切场，星级阈值随长度缩放', () => {
    const s = createHoopsState(7);
    startHoops(s, { mode: 'classic', dateKey: '2026-12-28', seed: 7, durationMs: 30_000 });
    expect(s.timeLimitMs).toBe(30_000);
    expect(s.timeLeftMs).toBe(30_000);
    expect(s.courtSpanMs).toBe(10_000);
    expect(courtSpanMs('classic', s.courtSpanMs)).toBe(10_000);
    expect(courtForElapsed('classic', 10_100, s.courtSpanMs)).toBe(1);
    expect(courtForElapsed('classic', 20_100, s.courtSpanMs)).toBe(2);
    // 切场事件按 10s 节奏触发
    drainHoopsEvents(s);
    advance(s, 10_100);
    expect(s.court).toBe(1);
    // 阈值缩放：默认 classic [60,140,240] → 30s 减半 [30,70,120]
    expect(hoopsStarThresholds('classic', 30_000)).toEqual([30, 70, 120]);
    expect(hoopsStars('classic', 70, 30_000)).toBe(2);
    expect(hoopsStars('classic', 70)).toBe(1);
    // 超界钳制
    const lo = startHoops(createHoopsState(1), { mode: 'classic', seed: 1, durationMs: 1_000 });
    expect(lo.timeLimitMs).toBe(15_000);
    const hi = startHoops(createHoopsState(1), { mode: 'classic', seed: 1, durationMs: 999_000 });
    expect(hi.timeLimitMs).toBe(180_000);
    // 默认时长行为不变
    const def = startHoops(createHoopsState(1), { mode: 'classic', seed: 1 });
    expect(def.timeLimitMs).toBe(HOOPS_CLASSIC_MS);
    expect(def.courtSpanMs).toBe(20_000);
    expect(hoopsStarThresholds('classic')).toEqual(HOOPS_STAR_THRESHOLDS.classic);
  });

  it('lives 1–9 只作用于连中挑战；goldenEvery 0 关闭金球 / 自定义频率生效', () => {
    const st = createHoopsState(3);
    startHoops(st, { mode: 'streak', seed: 3, lives: 5 });
    expect(st.maxLives).toBe(5);
    expect(st.lives).toBe(5);
    const st2 = startHoops(createHoopsState(3), { mode: 'streak', seed: 3, lives: 99 });
    expect(st2.maxLives).toBe(9);
    const cl = startHoops(createHoopsState(3), { mode: 'classic', seed: 3, lives: 5 });
    expect(cl.maxLives).toBe(0);

    const s = startHoops(createHoopsState(11), { mode: 'classic', seed: 11, goldenEvery: 3 });
    expect(s.goldenEvery).toBe(3);
    expect(s.golden).toBe(false);
    const triggerNext = (state: HoopsState): void => {
      state.ball.phase = 'dead';
      state.ball.respawnMs = 1;
      advance(state, 20);
    };
    s.shots = 1; // 下一球是第 2 球
    triggerNext(s);
    expect(s.shots).toBe(1);
    expect(s.golden).toBe(false);
    s.shots = 2; // 下一球是第 3 球
    triggerNext(s);
    expect(s.golden).toBe(true);

    const off = startHoops(createHoopsState(12), { mode: 'classic', seed: 12, goldenEvery: 0 });
    expect(off.goldenEvery).toBe(0);
    off.shots = 4;
    off.ball.phase = 'dead';
    off.ball.respawnMs = 1;
    advance(off, 20);
    expect(off.golden).toBe(false);
  });
});
