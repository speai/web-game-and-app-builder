import { describe, expect, it } from 'vitest';

function advance(s: WhackState, ms: number): void {
  for (let left = ms; left > 0; left -= 50) stepWhack(s, Math.min(50, left));
}
import {
  CLASSIC_MS,
  DAILY_MS,
  SURVIVAL_LIVES,
  WHACK_DOUBLE_MS,
  WHACK_FREEZE_MS,
  WHACK_HAMMER_MS,
  WHACK_HIT_ANIM_MS,
  WHACK_HOLES,
  WHACK_HOLE_LAYOUT,
  WHACK_KERNEL_VERSION,
  WHACK_STAR_THRESHOLDS,
  activeHoles,
  createWhackState,
  dailySeed,
  difficultyAt,
  drainWhackEvents,
  holePose,
  localDateKey,
  startWhack,
  stepWhack,
  strikeWhack,
  themeForElapsed,
  whackStarThresholds,
  whackStars,
  type WhackState,
} from '../src/index.js';

function started(mode: 'classic' | 'survival' | 'daily', seed = 12345): WhackState {
  const s = createWhackState(seed);
  startWhack(s, { mode, dateKey: '2026-12-27', seed });
  return s;
}

/** 推进直到出现第一个可敲的目标（最多 maxMs），返回 [洞号, 目标类型]。 */
function stepUntilTarget(s: WhackState, maxMs = 5000, kinds?: readonly string[]): { hole: number; kind: string } | null {
  for (let t = 0; t < maxMs; t += 16) {
    stepWhack(s, 16);
    for (const i of activeHoles(s)) {
      const h = s.holes[i]!;
      if (!kinds || kinds.includes(h.kind)) return { hole: i, kind: h.kind };
    }
  }
  return null;
}

describe('kernel-whack3d · 基础', () => {
  it('版本号与布局常量', () => {
    expect(WHACK_KERNEL_VERSION).toBe('0.12.0');
    expect(WHACK_HOLES).toBe(9);
    expect(WHACK_HOLE_LAYOUT).toHaveLength(9);
    expect(WHACK_HOLE_LAYOUT[0]!.x).toBeCloseTo(-2.35);
    expect(WHACK_HOLE_LAYOUT[4]!.x).toBe(0);
    expect(WHACK_HOLE_LAYOUT[4]!.z).toBe(0);
    expect(WHACK_HOLE_LAYOUT[8]!.x).toBeCloseTo(2.35);
    expect(WHACK_HOLE_LAYOUT[8]!.z).toBeCloseTo(2.35);
  });

  it('localDateKey / dailySeed 确定性', () => {
    expect(localDateKey(new Date(2026, 11, 27))).toBe('2026-12-27');
    expect(dailySeed('2026-12-27')).toBe(dailySeed('2026-12-27'));
    expect(dailySeed('2026-12-27')).not.toBe(dailySeed('2026-12-28'));
    expect(dailySeed('2026-12-27')).toBeGreaterThan(0);
  });

  it('主题按 20 秒轮换：花园 → 厨房 → 工坊', () => {
    expect(themeForElapsed(0)).toBe(0);
    expect(themeForElapsed(19_999)).toBe(0);
    expect(themeForElapsed(20_000)).toBe(1);
    expect(themeForElapsed(40_000)).toBe(2);
    expect(themeForElapsed(60_000)).toBe(0);
  });

  it('难度进度与三星阈值', () => {
    expect(difficultyAt('classic', 0)).toBe(0);
    expect(difficultyAt('classic', CLASSIC_MS / 2)).toBeCloseTo(0.5);
    expect(difficultyAt('classic', CLASSIC_MS * 2)).toBe(1);
    expect(difficultyAt('daily', DAILY_MS)).toBe(1);
    expect(difficultyAt('survival', 45_000)).toBe(1);
    expect(difficultyAt('survival', 90_000)).toBe(1);
    for (const mode of ['classic', 'survival', 'daily'] as const) {
      const th = WHACK_STAR_THRESHOLDS[mode];
      expect(whackStars(mode, 0)).toBe(0);
      expect(whackStars(mode, th[0] - 1)).toBe(0);
      expect(whackStars(mode, th[0])).toBe(1);
      expect(whackStars(mode, th[1])).toBe(2);
      expect(whackStars(mode, th[2])).toBe(3);
      expect(whackStars(mode, th[2] + 9999)).toBe(3);
    }
  });
});

describe('kernel-whack3d · 开局与倒计时', () => {
  it('经典模式 60 秒：时间耗尽自动结束', () => {
    const s = started('classic');
    expect(s.phase).toBe('playing');
    expect(s.timeLeftMs).toBe(CLASSIC_MS);
    expect(s.lives).toBe(SURVIVAL_LIVES);
    for (let i = 0; i < 61_000 / 50; i += 1) stepWhack(s, 50);
    expect(s.phase).toBe('ended');
    expect(s.endReason).toBe('time');
    expect(s.timeLeftMs).toBe(0);
    expect(s.elapsedMs).toBeGreaterThanOrEqual(CLASSIC_MS);
  });

  it('每日挑战 45 秒且同一日期 seed 完全一致', () => {
    const a = createWhackState(1);
    const b = createWhackState(999);
    startWhack(a, { mode: 'daily', dateKey: '2026-12-27' });
    startWhack(b, { mode: 'daily', dateKey: '2026-12-27' });
    expect(a.seed).toBe(dailySeed('2026-12-27'));
    expect(a.seed).toBe(b.seed);
    expect(a.timeLeftMs).toBe(DAILY_MS);
    for (let i = 0; i < 600; i += 1) {
      stepWhack(a, 50);
      stepWhack(b, 50);
    }
    expect(a.holes.map((h) => [h.kind, h.char])).toEqual(b.holes.map((h) => [h.kind, h.char]));
    expect(a.score).toBe(b.score);
    expect(a.spawnInMs).toBeCloseTo(b.spawnInMs, 6);
  });

  it('idle 状态 step / strike 不产生任何效果', () => {
    const s = createWhackState(7);
    stepWhack(s, 5000);
    expect(strikeWhack(s, 0)).toBe(0);
    expect(s.phase).toBe('idle');
    expect(s.elapsedMs).toBe(0);
    expect(activeHoles(s)).toEqual([]);
  });
});

describe('kernel-whack3d · 敲击得分', () => {
  it('开局 650ms 后开始冒头，且能敲中第一个普通角色', () => {
    const s = started('classic');
    const target = stepUntilTarget(s, 3000, ['mole', 'golden', 'freeze', 'double', 'hammer', 'bomb']);
    expect(target).not.toBeNull();
    expect(s.elapsedMs).toBeGreaterThanOrEqual(650);
    const t0 = s.elapsedMs;
    // 如果第一个是特殊物就继续等普通角色
    let t = target!;
    let guard = 0;
    while (t.kind !== 'mole' && guard < 40) {
      const h = s.holes[t.hole]!;
      stepWhack(s, h.upMs + 30);
      const n = stepUntilTarget(s, 4000, ['mole']);
      if (!n) break;
      t = n;
      guard += 1;
    }
    expect(t.kind).toBe('mole');
    const h = s.holes[t.hole]!;
    const score0 = s.score;
    const before = s.elapsedMs;
    expect(before).toBeGreaterThanOrEqual(t0 - 1);
    const delta = strikeWhack(s, t.hole);
    expect(delta).toBe(10);
    expect(s.score).toBe(score0 + 10);
    expect(s.combo).toBe(1);
    expect(s.hits).toBe(1);
    expect(h.hitMs).toBe(0);
    expect(h.lastStrike).toBe('hit');
    // 同一目标再敲 = 空敲（断连击）
    expect(strikeWhack(s, t.hole)).toBe(0);
    expect(s.combo).toBe(0);
    expect(s.misses).toBe(1);
  });

  it('连击每层 +10% 得分，封顶 +150%，连续命中递增', () => {
    const s = started('classic');
    s.elapsedMs = 1000;
    // 手动摆一个角色进洞
    const put = (hole: number, kind: 'mole' | 'golden'): void => {
      const h = s.holes[hole]!;
      h.kind = kind;
      h.char = 0;
      h.ageMs = 100;
      h.upMs = 2000;
      h.hitMs = -1;
      h.lastStrike = 'none';
    };
    const deltas: number[] = [];
    for (let k = 0; k < 6; k += 1) {
      put(k % 9, 'mole');
      deltas.push(strikeWhack(s, k % 9));
    }
    expect(deltas).toEqual([10, 11, 12, 13, 14, 15]);
    expect(s.combo).toBe(6);
    expect(s.bestCombo).toBe(6);
    // 15 连击后封顶：16 层仍是 25
    for (let k = 6; k < 22; k += 1) {
      put(k % 9, 'mole');
      strikeWhack(s, k % 9);
    }
    put(0, 'mole');
    expect(strikeWhack(s, 0)).toBe(25);
    expect(s.combo).toBe(23);
  });

  it('连击在空敲 / 漏掉 / 炸弹后清零', () => {
    const s = started('classic');
    const put = (hole: number, kind: 'mole' | 'bomb'): void => {
      const h = s.holes[hole]!;
      h.kind = kind;
      h.char = kind === 'mole' ? 0 : -1;
      h.ageMs = 100;
      h.upMs = 5000;
      h.hitMs = -1;
      h.lastStrike = 'none';
    };
    put(0, 'mole');
    strikeWhack(s, 0);
    put(1, 'mole');
    strikeWhack(s, 1);
    expect(s.combo).toBe(2);
    // 空敲
    strikeWhack(s, 8);
    expect(s.combo).toBe(0);
    // 漏掉：角色自然缩回
    put(2, 'mole');
    s.holes[2]!.ageMs = s.holes[2]!.upMs - 5;
    stepWhack(s, 50);
    expect(s.holes[2]!.kind).toBe('none');
    expect(s.escaped).toBe(1);
    expect(s.combo).toBe(0);
    // 炸弹
    put(3, 'mole');
    strikeWhack(s, 3);
    put(4, 'bomb');
    strikeWhack(s, 4);
    expect(s.combo).toBe(0);
    expect(s.bombsHit).toBe(1);
  });

  it('经典模式炸弹：-20 分（不低于 0）且 -3 秒', () => {
    const s = started('classic');
    s.score = 100;
    const t = s.timeLeftMs;
    const h = s.holes[3]!;
    h.kind = 'bomb';
    h.ageMs = 50;
    h.upMs = 1200;
    h.hitMs = -1;
    expect(strikeWhack(s, 3)).toBe(0);
    expect(s.score).toBe(80);
    expect(s.timeLeftMs).toBeCloseTo(t - 3000, 3);
    // 分数不会变成负数
    const s2 = started('classic');
    s2.score = 5;
    s2.holes[0]!.kind = 'bomb';
    s2.holes[0]!.upMs = 1200;
    s2.holes[0]!.hitMs = -1;
    strikeWhack(s2, 0);
    expect(s2.score).toBe(0);
  });

  it('每日挑战炸弹：-15 分且 -2 秒', () => {
    const s = started('daily');
    s.score = 50;
    const t = s.timeLeftMs;
    const h = s.holes[5]!;
    h.kind = 'bomb';
    h.ageMs = 50;
    h.upMs = 1200;
    h.hitMs = -1;
    strikeWhack(s, 5);
    expect(s.score).toBe(35);
    expect(s.timeLeftMs).toBeCloseTo(t - 2000, 3);
  });

  it('金角色：30 分并 +1.5 秒，不超过时间上限', () => {
    const s = started('classic');
    s.timeLeftMs = 1000;
    const h = s.holes[0]!;
    h.kind = 'golden';
    h.char = 2;
    h.ageMs = 50;
    h.upMs = 900;
    h.hitMs = -1;
    expect(strikeWhack(s, 0)).toBe(30);
    expect(s.goldenHits).toBe(1);
    expect(s.timeLeftMs).toBeCloseTo(2500, 3);
    s.timeLeftMs = CLASSIC_MS - 100;
    s.holes[1]!.kind = 'golden';
    s.holes[1]!.ageMs = 50;
    s.holes[1]!.upMs = 900;
    s.holes[1]!.hitMs = -1;
    strikeWhack(s, 1);
    expect(s.timeLeftMs).toBe(CLASSIC_MS);
  });

  it('非法洞号与未开局不结算', () => {
    const s = started('classic');
    expect(strikeWhack(s, -1)).toBe(0);
    expect(strikeWhack(s, 9)).toBe(0);
    expect(strikeWhack(s, 1.5)).toBe(0);
    expect(s.strikes).toBe(0);
  });
});

describe('kernel-whack3d · 道具', () => {
  function putItem(s: WhackState, hole: number, kind: 'freeze' | 'double' | 'hammer'): void {
    const h = s.holes[hole]!;
    h.kind = kind;
    h.char = -1;
    h.ageMs = 50;
    h.upMs = 1900;
    h.hitMs = -1;
    h.lastStrike = 'none';
  }

  it('冰冻：暂停倒计时、暂停洞口老化与生成，持续 4.5 秒', () => {
    const s = started('classic');
    putItem(s, 0, 'freeze');
    s.holes[1]!.kind = 'mole';
    s.holes[1]!.char = 1;
    s.holes[1]!.ageMs = 10;
    s.holes[1]!.upMs = 400;
    s.holes[1]!.hitMs = -1;
    expect(strikeWhack(s, 0)).toBe(3);
    expect(s.freezeMs).toBe(WHACK_FREEZE_MS);
    const time0 = s.timeLeftMs;
    const age0 = s.holes[1]!.ageMs;
    const spawn0 = s.spawnInMs;
    stepWhack(s, 1000);
    expect(s.timeLeftMs).toBeCloseTo(time0, 3);
    expect(s.holes[1]!.ageMs).toBe(age0);
    expect(s.spawnInMs).toBe(spawn0);
    expect(s.holes[1]!.kind).toBe('mole');
    expect(s.freezeMs).toBeCloseTo(WHACK_FREEZE_MS - 1000, 3);
    // 冰冻结束后 1 秒内那个 400ms 寿命的角色会漏掉
    advance(s, 4000);
    expect(s.freezeMs).toBe(0);
    expect(s.holes[1]!.kind).toBe('none');
    expect(s.escaped).toBe(1);
  });

  it('双倍：8 秒内得分 ×2，命中消耗计时', () => {
    const s = started('classic');
    putItem(s, 0, 'double');
    strikeWhack(s, 0);
    expect(s.doubleMs).toBe(WHACK_DOUBLE_MS);
    const h = s.holes[1]!;
    h.kind = 'mole';
    h.char = 0;
    h.ageMs = 50;
    h.upMs = 2000;
    h.hitMs = -1;
    expect(strikeWhack(s, 1)).toBe(20);
    advance(s, 4000);
    expect(s.doubleMs).toBeCloseTo(WHACK_DOUBLE_MS - 4000, 3);
  });

  it('重锤：7 秒内 ×1.5 且炸弹可安全砸哑（+10 并保留连击）', () => {
    const s = started('classic');
    putItem(s, 0, 'hammer');
    strikeWhack(s, 0);
    expect(s.hammerMs).toBe(WHACK_HAMMER_MS);
    const h = s.holes[1]!;
    h.kind = 'mole';
    h.char = 0;
    h.ageMs = 50;
    h.upMs = 2000;
    h.hitMs = -1;
    expect(strikeWhack(s, 1)).toBe(15); // 10 × 1.5（combo 0）
    h.kind = 'bomb';
    h.hitMs = -1;
    h.ageMs = 50;
    const score0 = s.score;
    const time0 = s.timeLeftMs;
    expect(strikeWhack(s, 1)).toBe(17); // 10 × 1.1(combo=1) × 1.5 = 16.5 → 17
    expect(s.score).toBe(score0 + 17);
    expect(s.combo).toBe(2);
    expect(s.timeLeftMs).toBeCloseTo(time0, 3);
    expect(s.bombsHit).toBe(1);
    expect(s.lives).toBe(SURVIVAL_LIVES);
  });

  it('道具同吃双倍与重锤：倍率相乘', () => {
    const s = started('classic');
    putItem(s, 0, 'double');
    strikeWhack(s, 0);
    putItem(s, 1, 'hammer');
    strikeWhack(s, 1);
    const h = s.holes[2]!;
    h.kind = 'mole';
    h.char = 0;
    h.ageMs = 50;
    h.upMs = 2000;
    h.hitMs = -1;
    // 道具不叠连击：10 × 2(双倍) × 1.5(重锤) = 30
    expect(strikeWhack(s, 2)).toBe(30);
  });
});

describe('kernel-whack3d · 生存模式', () => {
  it('漏掉角色扣 1 条命，漏 3 只结束', () => {
    const s = started('survival');
    expect(s.lives).toBe(3);
    s.timeLimitMs = 0;
    for (let k = 0; k < 3; k += 1) {
      const h = s.holes[k]!;
      h.kind = 'mole';
      h.char = 0;
      h.ageMs = 0;
      h.upMs = 100;
      h.hitMs = -1;
    }
    stepWhack(s, 50);
    expect(s.lives).toBe(3);
    stepWhack(s, 100);
    expect(s.lives).toBe(0);
    expect(s.phase).toBe('ended');
    expect(s.endReason).toBe('lives');
    expect(s.escaped).toBe(3);
  });

  it('生存模式敲炸弹扣 1 条命并结束', () => {
    const s = started('survival');
    s.lives = 1;
    const h = s.holes[0]!;
    h.kind = 'bomb';
    h.ageMs = 50;
    h.upMs = 1200;
    h.hitMs = -1;
    strikeWhack(s, 0);
    expect(s.lives).toBe(0);
    expect(s.phase).toBe('ended');
    expect(s.endReason).toBe('lives');
    // 结束后不再推进、不再计分
    const score0 = s.score;
    stepWhack(s, 100);
    expect(strikeWhack(s, 1)).toBe(0);
    expect(s.score).toBe(score0);
  });

  it('生存模式不限时：30 秒后仍在进行', () => {
    const s = started('survival');
    s.lives = 99;
    s.holes.forEach((h) => {
      h.kind = 'none';
      h.hitMs = -1;
    });
    // 每到临近漏掉就把洞清空，避免扣命
    for (let i = 0; i < 600; i += 1) {
      stepWhack(s, 50);
      for (const h of s.holes) {
        if (h.kind === 'mole' || h.kind === 'golden') h.kind = 'none';
      }
    }
    expect(s.phase).toBe('playing');
    expect(s.elapsedMs).toBeGreaterThan(29_000);
    expect(s.theme).toBe(1);
  });
});

describe('kernel-whack3d · 事件与姿态', () => {
  it('命中 / 生成 / 结束事件可被 drain 取走且队列清空', () => {
    const s = started('classic');
    drainWhackEvents(s);
    const t = stepUntilTarget(s, 3000, ['mole']);
    expect(t).not.toBeNull();
    // 清掉所有其它洞，确保只敲这个
    for (let i = 0; i < WHACK_HOLES; i += 1) {
      if (i !== t!.hole) s.holes[i]!.kind = 'none';
    }
    const ev0 = drainWhackEvents(s);
    expect(ev0.some((e) => e.type === 'spawn')).toBe(true);
    expect(drainWhackEvents(s)).toEqual([]);
    strikeWhack(s, t!.hole);
    const ev1 = drainWhackEvents(s);
    const hit = ev1.find((e) => e.type === 'hit');
    expect(hit).toBeTruthy();
    expect(hit!.hole).toBe(t!.hole);
    expect(hit!.value).toBe(10);
    finishBy(s);
    const ev2 = drainWhackEvents(s);
    expect(ev2.some((e) => e.type === 'end')).toBe(true);
  });

  it('命中动画 520ms 后目标消失', () => {
    const s = started('classic');
    const h = s.holes[4]!;
    h.kind = 'mole';
    h.char = 3;
    h.ageMs = 100;
    h.upMs = 5000;
    h.hitMs = -1;
    strikeWhack(s, 4);
    stepWhack(s, 300);
    expect(h.kind).toBe('mole');
    expect(h.hitMs).toBeCloseTo(300, 3);
    stepWhack(s, WHACK_HIT_ANIM_MS);
    expect(h.kind).toBe('none');
    expect(h.char).toBe(-1);
    expect(h.hitMs).toBe(-1);
  });

  it('holePose：未冒头不可见，冒头过冲，缩回前回落，命中后下沉', () => {
    const s = started('classic');
    const h = s.holes[0]!;
    expect(holePose(h).visible).toBe(false);
    h.kind = 'mole';
    h.upMs = 2000;
    h.ageMs = 0;
    expect(holePose(h).rise).toBeCloseTo(0, 5);
    h.ageMs = 75;
    expect(holePose(h).rise).toBeGreaterThan(1); // 过冲
    h.ageMs = 1000;
    expect(holePose(h).rise).toBe(1);
    h.ageMs = 1950;
    expect(holePose(h).rise).toBeLessThan(0.5);
    h.ageMs = 1000;
    h.hitMs = 0;
    const p0 = holePose(h);
    expect(p0.visible).toBe(true);
    expect(p0.recoil).toBe(0);
    h.hitMs = 120;
    const p1 = holePose(h);
    expect(p1.recoil).toBeGreaterThan(0);
    expect(p1.rise).toBeLessThan(1);
    h.hitMs = WHACK_HIT_ANIM_MS;
    expect(holePose(h).visible).toBe(false);
  });

  it('同 seed 同输入产生完全一致的一整局（回放确定性）', () => {
    const play = (): { score: number; hits: number; events: string[] } => {
      const s = started('classic', 424242);
      const log: string[] = [];
      for (let i = 0; i < 1200; i += 1) {
        stepWhack(s, 50);
        for (const e of drainWhackEvents(s)) log.push(`${e.type}:${e.hole}:${e.kind}:${e.value}`);
        const targets = activeHoles(s).filter((idx) => s.holes[idx]!.kind !== 'bomb');
        if (targets.length > 0 && i % 2 === 0) strikeWhack(s, targets[0]!);
      }
      return { score: s.score, hits: s.hits, events: log };
    };
    const a = play();
    const b = play();
    expect(a.score).toBe(b.score);
    expect(a.hits).toBe(b.hits);
    expect(a.score).toBeGreaterThan(50);
    expect(a.events).toEqual(b.events);
  });
});

function finishBy(s: WhackState): void {
  s.phase = 'ended';
  s.endReason = 'time';
  s.events.push({ type: 'end', hole: -1, kind: 'none', char: -1, value: 0, combo: s.combo, x: 0, z: 0 });
}
describe('kernel-whack3d · Studio 玩法参数（0.8.0）', () => {
  it('durationMs 仅作用于经典 / 每日并钳制 15–180s；进度与星级阈值随长度缩放', () => {
    const s = createWhackState(42);
    startWhack(s, { mode: 'classic', dateKey: '2026-12-28', seed: 42, durationMs: 30_000 });
    expect(s.timeLimitMs).toBe(30_000);
    expect(s.timeLeftMs).toBe(30_000);
    expect(difficultyAt('classic', 15_000, s.timeLimitMs)).toBeCloseTo(0.5, 5);
    // 30s 时长下 15s 已达到 0.5 进度（默认 60s 只有 0.25）
    expect(difficultyAt('classic', 15_000)).toBeCloseTo(0.25, 5);
    expect(whackStarThresholds('classic', 30_000)).toEqual(WHACK_STAR_THRESHOLDS.classic.map((v) => Math.round(v * 0.5)));
    expect(whackStars('classic', Math.round(WHACK_STAR_THRESHOLDS.classic[0] * 0.5), 30_000)).toBe(1);
    expect(whackStars('classic', Math.round(WHACK_STAR_THRESHOLDS.classic[1] * 0.5), 30_000)).toBe(2);
    const lo = createWhackState(1);
    startWhack(lo, { mode: 'classic', seed: 1, durationMs: 500 });
    expect(lo.timeLimitMs).toBe(15_000);
    const hi = createWhackState(1);
    startWhack(hi, { mode: 'classic', seed: 1, durationMs: 999_000 });
    expect(hi.timeLimitMs).toBe(180_000);
    const daily = createWhackState(1);
    startWhack(daily, { mode: 'daily', dateKey: '2026-12-28', durationMs: 30_000 });
    expect(daily.timeLimitMs).toBe(30_000);
    const surv = createWhackState(1);
    startWhack(surv, { mode: 'survival', seed: 1, durationMs: 30_000 });
    expect(surv.timeLimitMs).toBe(0);
    // 默认不变
    const def = createWhackState(1);
    startWhack(def, { mode: 'classic', seed: 1 });
    expect(def.timeLimitMs).toBe(CLASSIC_MS);
  });

  it('lives 1–9 只作用于生存模式；themeSpanMs 控制场景轮换节奏', () => {
    const st = createWhackState(5);
    startWhack(st, { mode: 'survival', seed: 5, lives: 5 });
    expect(st.maxLives).toBe(5);
    expect(st.lives).toBe(5);
    const cl = createWhackState(5);
    startWhack(cl, { mode: 'classic', seed: 5, lives: 9 });
    expect(cl.maxLives).toBe(SURVIVAL_LIVES);

    expect(themeForElapsed(9_999, 10_000)).toBe(0);
    expect(themeForElapsed(10_000, 10_000)).toBe(1);
    expect(themeForElapsed(20_000, 10_000)).toBe(2);
    expect(themeForElapsed(30_000, 10_000)).toBe(0);
    const s = createWhackState(9);
    startWhack(s, { mode: 'classic', seed: 9, themeSpanMs: 10_000 });
    expect(s.themeSpanMs).toBe(10_000);
    advance(s, 10_100);
    expect(s.theme).toBe(1);
  });

  it('hazardScale 提高炸弹密度且钳制在 0.25–2', () => {
    const countBombs = (scale: number): number => {
      let bombs = 0;
      for (const seed of [11, 22, 33, 44, 55]) {
        const s = createWhackState(seed);
        startWhack(s, { mode: 'classic', seed, hazardScale: scale });
        for (let t = 0; t < 45_000 && s.phase === 'playing'; t += 50) {
          stepWhack(s, 50);
          for (const ev of drainWhackEvents(s)) if (ev.type === 'spawn' && ev.kind === 'bomb') bombs += 1;
        }
      }
      return bombs;
    };
    const low = countBombs(0.5);
    const std = countBombs(1);
    const high = countBombs(1.6);
    expect(high).toBeGreaterThanOrEqual(std);
    expect(std).toBeGreaterThanOrEqual(low);
    expect(high).toBeGreaterThan(low);
    const s = createWhackState(1);
    startWhack(s, { mode: 'classic', seed: 1, hazardScale: 9 });
    expect(s.hazardScale).toBe(2);
    startWhack(s, { mode: 'classic', seed: 1, hazardScale: 0.01 });
    expect(s.hazardScale).toBe(0.25);
    startWhack(s, { mode: 'classic', seed: 1 });
    expect(s.hazardScale).toBe(1);
  });
});
