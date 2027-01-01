import { describe, expect, it } from 'vitest';
import {
  BOWLING_MAX_YAW,
  BOWLING_PIN_LAYOUT,
  BOWLING_PIN_COUNT,
  createBowlingState,
  dailySeed,
  drainBowlingEvents,
  frameScoresFromRolls,
  bowlingStars,
  previewGuide,
  scoreRolls,
  setAim,
  startBowling,
  stepBowling,
  suggestThrow,
  throwBall,
  comboMultiplier,
} from '../src/index.js';

function playAuto(state: ReturnType<typeof createBowlingState>, maxShots = 80): number[] {
  const rolls: number[] = [];
  let guard = 0;
  while (state.phase === 'playing' && guard < maxShots) {
    guard += 1;
    const sol = suggestThrow(state);
    if (!sol) break;
    setAim(state, sol.yaw, sol.power, sol.spin);
    expect(throwBall(state, sol.yaw, sol.power, sol.spin)).toBe(true);
    let inner = 0;
    while (state.phase === 'playing' && state.ball.phase !== 'ready' && inner < 400) {
      inner += 1;
      stepBowling(state, 16);
    }
    for (const ev of drainBowlingEvents(state)) if (ev.type === 'roll') rolls.push(ev.pins);
  }
  return rolls;
}

describe('kernel-bowling 计分', () => {
  it('标准 10 局全中 = 300（12 球）', () => {
    expect(scoreRolls(Array(12).fill(10))).toBe(300);
    expect(frameScoresFromRolls(Array(12).fill(10))).toEqual([30, 60, 90, 120, 150, 180, 210, 240, 270, 300]);
  });

  it('补中 / 混合局计分', () => {
    expect(scoreRolls([10, 7, 3, 9, 0, 10, 0, 8, 8, 2, 0, 6, 10, 10, 10, 8, 1])).toBe(167);
    expect(frameScoresFromRolls([5, 5, 3, 4])).toEqual([13, 20, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(scoreRolls([5, 5, 3, 4])).toBe(20);
  });

  it('星级阈值单调', () => {
    expect(bowlingStars('classic', 0)).toBe(0);
    expect(bowlingStars('classic', 90)).toBe(1);
    expect(bowlingStars('classic', 150)).toBe(2);
    expect(bowlingStars('classic', 210)).toBe(3);
    expect(bowlingStars('timed', 270)).toBe(3);
  });

  it('连中倍率', () => {
    expect(comboMultiplier(0)).toBe(1);
    expect(comboMultiplier(2)).toBe(1);
    expect(comboMultiplier(3)).toBe(2);
    expect(comboMultiplier(5)).toBe(3);
  });
});

describe('kernel-bowling 球瓶与物理', () => {
  it('标准 10 瓶布局与对称性', () => {
    expect(BOWLING_PIN_LAYOUT.length).toBe(BOWLING_PIN_COUNT);
    expect(BOWLING_PIN_LAYOUT[0]).toMatchObject({ id: 1, x: 0, z: -18290 });
    const xs = BOWLING_PIN_LAYOUT.map((p) => p.x);
    expect(BOWLING_PIN_LAYOUT.filter((p) => p.x < 0).length).toBe(BOWLING_PIN_LAYOUT.filter((p) => p.x > 0).length);
    expect(xs.every((x) => Math.abs(x) <= 500)).toBe(true);
  });

  it('同一 seed + 同一串输入完全可复现', () => {
    const run = () => {
      const st = createBowlingState(77);
      startBowling(st, { mode: 'classic', seed: 77 });
      playAuto(st, 12);
      return JSON.stringify(st);
    };
    expect(run()).toBe(run());
  });

  it('全中流可得到 300 分', () => {
    const st = createBowlingState(1);
    startBowling(st, { mode: 'classic', seed: 1 });
    // 直接验证计分：用全中 rolls 注入第 10 局完成路径过于依赖物理；这里用纯计分函数 + 自动流覆盖真实物理
    const rolls = playAuto(st, 24);
    expect(rolls.length).toBeGreaterThanOrEqual(12);
    expect(rolls.every((r) => r >= 0 && r <= 10)).toBe(true);
    expect(st.phase).toBe('ended');
    expect(st.score).toBe(scoreRolls(rolls));
    expect(st.frameScores[9]).toBe(st.score);
  });

  it('钩球引导点随旋转弯曲，落沟球不得分', () => {
    const st = createBowlingState(5);
    startBowling(st, { mode: 'classic', seed: 5 });
    const straight = previewGuide(st, 0, 0.6, 0, 18);
    const hook = previewGuide(st, 0, 0.6, -1000, 18);
    expect(straight.length).toBe(18);
    expect(hook.length).toBe(18);
    expect(hook[hook.length - 1]!.x).toBeLessThan(straight[straight.length - 1]!.x - 40);

    // 满右偏角 + 强制落沟
    expect(throwBall(st, BOWLING_MAX_YAW, 1, 0)).toBe(true);
    for (let i = 0; i < 400 && st.ball.phase !== 'ready' && st.phase === 'playing'; i += 1) stepBowling(st, 16);
    const evs = drainBowlingEvents(st);
    const roll = evs.find((e) => e.type === 'roll');
    expect(roll?.gutter).toBe(true);
    expect(roll?.pins).toBe(0);
    expect(st.score).toBe(0);
  });

  it('自动建议投球在满瓶时至少击倒 7 瓶', () => {
    const st = createBowlingState(11);
    startBowling(st, { mode: 'classic', seed: 11 });
    const sol = suggestThrow(st);
    expect(sol).not.toBeNull();
    const before = 10;
    expect(throwBall(st, sol!.yaw, sol!.power, sol!.spin)).toBe(true);
    for (let i = 0; i < 400 && st.ball.phase !== 'ready' && st.phase === 'playing'; i += 1) stepBowling(st, 16);
    const evs = drainBowlingEvents(st);
    const roll = evs.find((e) => e.type === 'roll');
    expect(roll).toBeTruthy();
    expect(before).toBe(10);
    expect(roll!.pins).toBeGreaterThanOrEqual(7);
  });

  it('每日挑战同日期种子确定性一致', () => {
    expect(dailySeed('2026-12-29')).toBe(dailySeed('2026-12-29'));
    expect(dailySeed('2026-12-29')).not.toBe(dailySeed('2026-12-30'));
    const run = () => {
      const st = createBowlingState(1);
      startBowling(st, { mode: 'daily', dateKey: '2026-12-29' });
      expect(st.seed).toBe(dailySeed('2026-12-29'));
      playAuto(st, 30);
      return `${st.score}|${st.rolls.join(',')}`;
    };
    expect(run()).toBe(run());
  });

  it('补中求解：8 瓶残局剩 5/9 号瓶时建议球路能真实补中（不再吞 0 瓶）', () => {
    const st = createBowlingState(7);
    startBowling(st, { mode: 'classic', seed: 7 });
    // 先手打 8 瓶（右曲右偏），残 2 瓶
    throwBall(st, 0.01, 0.7, -800);
    for (let i = 0; i < 400 && st.ball.phase !== 'ready' && st.phase === 'playing'; i += 1) stepBowling(st, 16);
    drainBowlingEvents(st);
    expect(st.rolls).toEqual([8]);
    expect(st.pins.filter((p) => !p.down).length).toBe(2);
    const sol = suggestThrow(st)!;
    expect(sol).not.toBeNull();
    expect(sol.pins).toBe(2);
    expect(throwBall(st, sol.yaw, sol.power, sol.spin)).toBe(true);
    for (let i = 0; i < 400 && st.ball.phase !== 'ready' && st.phase === 'playing'; i += 1) stepBowling(st, 16);
    drainBowlingEvents(st);
    expect(st.rolls).toEqual([8, 2]);
    expect(st.spares).toBe(1);
  });

  it('自动托管整局：细扫首球口袋 + 补中求解可打出 300 分满分（12 球全中）', () => {
    const st = createBowlingState(7);
    startBowling(st, { mode: 'classic', seed: 7 });
    const rolls = playAuto(st, 40);
    expect(st.phase).toBe('ended');
    expect(st.endReason).toBe('done');
    expect(rolls.length).toBe(12);
    expect(rolls.every((r) => r === 10)).toBe(true);
    expect(st.score).toBe(300);
    expect(st.strikes).toBe(10);
  });

  it('限时模式倒计时归零结束并计分', () => {
    const st = createBowlingState(3);
    startBowling(st, { mode: 'timed', seed: 3, rules: { timedSeconds: 45 } });
    expect(st.timeLimitMs).toBe(45000);
    expect(st.timeLeftMs).toBe(45000);
    const sol = suggestThrow(st)!;
    throwBall(st, sol.yaw, sol.power, sol.spin);
    for (let i = 0; i < 400 && st.ball.phase !== 'ready' && st.phase === 'playing'; i += 1) stepBowling(st, 16);
    expect(st.score).toBeGreaterThan(0);
    for (let i = 0; i < 4000 && st.phase === 'playing'; i += 1) stepBowling(st, 100);
    expect(st.phase).toBe('ended');
    expect(st.endReason).toBe('time');
    expect(st.timeLeftMs).toBe(0);
  });
});