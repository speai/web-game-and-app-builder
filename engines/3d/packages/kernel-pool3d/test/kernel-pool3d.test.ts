import { describe, expect, it } from 'vitest';
import {
  BALL_R,
  POCKETS,
  POOL_THEMES,
  RACK_ORDER,
  TABLE_HALF_L,
  TABLE_HALF_W,
  activeObjectBalls,
  aimPreview,
  autoSolvePool,
  autoStep,
  cueBall,
  dailySeed,
  drainPoolEvents,
  finishPool,
  localDateKey,
  poolSummary,
  shootPool,
  startPool,
  stepPool,
  suggestShot,
} from '../src/index.js';

function settle(st: ReturnType<typeof startPool>, maxSec = 30): void {
  let t = 0;
  while (st.phase === 'moving' && t < maxSec) {
    stepPool(st, 1 / 120);
    t += 1 / 120;
  }
}

describe('pool3d 内核 · 摆球与确定性', () => {
  it('标准摆球：16 球、1 号顶点、8 号第三排中心、底排一实一花、无重叠且在台内', () => {
    const st = startPool('clear');
    expect(st.balls).toHaveLength(16);
    expect(st.balls.filter((b) => b.active)).toHaveLength(16);
    expect(RACK_ORDER[0]).toBe(1);
    expect(RACK_ORDER[4]).toBe(8);
    expect(RACK_ORDER[10]).toBe(13);
    expect(RACK_ORDER[14]).toBe(15);
    const objs = activeObjectBalls(st);
    const one = objs.find((b) => b.id === 1)!;
    const eight = objs.find((b) => b.id === 8)!;
    const apexX = Math.min(...objs.map((b) => b.x));
    expect(one.x).toBeCloseTo(apexX, 5);
    expect(eight.x).toBeGreaterThan(one.x);
    for (const b of st.balls) {
      expect(Math.abs(b.x)).toBeLessThan(TABLE_HALF_L - BALL_R);
      expect(Math.abs(b.z)).toBeLessThan(TABLE_HALF_W - BALL_R);
      for (const o of st.balls) {
        if (o.id <= b.id) continue;
        expect(Math.hypot(o.x - b.x, o.z - b.z)).toBeGreaterThanOrEqual(2 * BALL_R - 1e-6);
      }
    }
    expect(cueBall(st).x).toBeCloseTo(-0.62, 6);
  });

  it('每日摆球确定性与日期键', () => {
    const d = new Date(2026, 11, 29, 10, 30);
    expect(localDateKey(d)).toBe('2026-12-29');
    expect(localDateKey(new Date(2027, 0, 5))).toBe('2027-01-05');
    const a = startPool('daily', { dateKey: '2026-12-29' });
    const b = startPool('daily', { dateKey: '2026-12-29' });
    const c = startPool('daily', { dateKey: '2026-12-30' });
    expect(a.seed).toBe(dailySeed('2026-12-29'));
    expect(a.balls.map((x) => [x.x, x.z])).toEqual(b.balls.map((x) => [x.x, x.z]));
    expect(a.balls[1]!.z).not.toBe(c.balls[1]!.z);
    expect(a.dateKey).toBe('2026-12-29');
    expect(POOL_THEMES).toEqual(['classic', 'neon', 'royal']);
  });

  it('三模式初始化：清台 / 每日有杆数上限，限时不限杆', () => {
    expect(startPool('clear', { shotLimit: 20 }).shotsLeft).toBe(20);
    expect(startPool('clear', { shotLimit: 99 }).maxShots).toBe(60);
    expect(startPool('timed').maxShots).toBe(0);
    expect(startPool('daily', { dateKey: '2026-12-29', shotLimit: 18 }).shotsLeft).toBe(18);
    expect(startPool('clear').phase).toBe('aiming');
  });
});

describe('pool3d 内核 · 物理运动', () => {
  it('开球：发射事件、球碰球、滚动摩擦停球、杆数递减并回到瞄准态', () => {
    const st = startPool('clear');
    expect(shootPool(st, 0, 0.96)).toBe(true);
    expect(st.phase).toBe('moving');
    expect(st.shotsLeft).toBe(19);
    expect(st.shotCount).toBe(1);
    expect(shootPool(st, 0, 0.5)).toBe(false);
    const events = [...drainPoolEvents(st)];
    let t = 0;
    while (st.phase === 'moving' && t < 30) {
      events.push(...stepPool(st, 1 / 120));
      t += 1 / 120;
    }
    expect(st.phase).toBe('aiming');
    expect(events.some((e) => e.type === 'shoot')).toBe(true);
    expect(events.some((e) => e.type === 'ball-hit')).toBe(true);
    expect(events.some((e) => e.type === 'turn-end')).toBe(true);
    const moved = st.balls.filter((b) => b.id > 0 && Math.hypot(b.x - 0.58, b.z) > 0.05);
    expect(moved.length).toBeGreaterThan(2);
    expect(st.events.length).toBe(0);
  });

  it('直球入袋：幽灵球瞄准后目标球落袋、得分与连击', () => {
    const st = startPool('clear');
    for (const b of st.balls) b.active = b.id === 0 || b.id === 1;
    const cue = cueBall(st);
    const ball = st.balls[1]!;
    const pocket = POCKETS[3]!;
    cue.x = -0.1;
    cue.z = -0.35;
    ball.x = 0.92;
    ball.z = 0.42;
    const px = pocket.x - ball.x;
    const pz = pocket.z - ball.z;
    const bp = Math.hypot(px, pz);
    const gx = ball.x - (px / bp) * 2 * BALL_R;
    const gz = ball.z - (pz / bp) * 2 * BALL_R;
    const angle = Math.atan2(gz - cue.z, gx - cue.x);
    const preview = aimPreview(st, angle, 0.7);
    expect(preview.hit).toBe('ball');
    expect(preview.targetBallId).toBe(1);
    expect(preview.objectDir).not.toBeNull();
    shootPool(st, angle, 0.72);
    settle(st);
    expect(st.phase).toBe('aiming');
    expect(st.pocketedCount).toBe(1);
    expect(st.pocketedMask & (1 << 1)).toBeTruthy();
    expect(st.balls[1]!.active).toBe(false);
    expect(st.score).toBeGreaterThanOrEqual(100);
    expect(st.streak).toBe(1);
  });

  it('母球落袋（滑杆）：扣分、停杆后回到开球点', () => {
    const st = startPool('clear');
    for (const b of st.balls) b.active = b.id === 0;
    const cue = cueBall(st);
    cue.x = 0.9;
    cue.z = 0.42;
    const pocket = POCKETS[3]!;
    shootPool(st, Math.atan2(pocket.z - cue.z, pocket.x - cue.x), 0.55);
    settle(st);
    expect(st.phase).toBe('aiming');
    expect(st.scratchCount).toBe(1);
    expect(st.score).toBe(0);
    expect(st.balls[0]!.active).toBe(true);
    expect(st.balls[0]!.x).toBeCloseTo(-0.62, 5);
    expect(st.balls[0]!.z).toBeCloseTo(0, 5);
  });

  it('库边反弹：单球斜向击打后减速停球且不出界', () => {
    const st = startPool('clear');
    for (const b of st.balls) b.active = b.id === 0;
    const cue = cueBall(st);
    cue.x = 0;
    cue.z = 0;
    shootPool(st, 0.6, 0.5);
    let cushions = 0;
    let t = 0;
    while (st.phase === 'moving' && t < 30) {
      for (const e of stepPool(st, 1 / 120)) if (e.type === 'cushion') cushions += 1;
      t += 1 / 120;
      expect(Math.abs(st.balls[0]!.x)).toBeLessThanOrEqual(TABLE_HALF_L - BALL_R + 1e-6);
      expect(Math.abs(st.balls[0]!.z)).toBeLessThanOrEqual(TABLE_HALF_W - BALL_R + 1e-6);
    }
    expect(cushions).toBeGreaterThan(0);
    expect(st.phase).toBe('aiming');
  });

  it('瞄准辅助线：库边反弹路径三点且反弹方向镜像', () => {
    const st = startPool('clear');
    for (const b of st.balls) b.active = b.id === 0;
    const cue = cueBall(st);
    cue.x = 0;
    cue.z = 0;
    const p = aimPreview(st, 0.1, 0.5);
    expect(p.hit).toBe('cushion');
    expect(p.cuePath).toHaveLength(3);
    expect(p.ghost!.x).toBeCloseTo(TABLE_HALF_L - BALL_R, 5);
    expect(p.cuePath[2]!.x).toBeLessThan(p.ghost!.x);
  });
});

describe('pool3d 内核 · 模式结算与自动求解', () => {
  it('杆数耗尽判负；清台胜利按用杆比例评星并给剩余杆奖励', () => {
    const lose = startPool('clear', { shotLimit: 4 });
    lose.shotsLeft = 1;
    for (const b of lose.balls) b.active = b.id === 0;
    shootPool(lose, 0, 0.2);
    settle(lose);
    expect(lose.phase).toBe('ended');
    expect(lose.result?.reason).toBe('shots');
    expect(lose.result?.won).toBe(false);
    expect(lose.result?.stars).toBe(0);

    const win = startPool('clear', { shotLimit: 20 });
    win.shotCount = 11;
    win.maxShots = 20;
    win.shotsLeft = 9;
    for (const b of win.balls) b.active = b.id === 0;
    win.pocketedMask = 0xffff;
    win.pocketedCount = 15;
    const res = finishPool(win, 'cleared');
    expect(res?.won).toBe(true);
    expect(res?.stars).toBe(3);
    expect(res?.score).toBeGreaterThanOrEqual(9 * 60);
    expect(res?.reason).toBe('cleared');
  });

  it('限时结束：按进球数评星；0 球未胜', () => {
    const a = startPool('timed');
    a.pocketedCount = 10;
    const r = finishPool(a, 'time');
    expect(r?.won).toBe(true);
    expect(r?.stars).toBe(3);
    expect(r?.reason).toBe('time');
    const b = startPool('timed');
    const r2 = finishPool(b, 'time');
    expect(r2?.won).toBe(false);
    expect(r2?.stars).toBe(0);
  });

  it('每日模式同日期与同输入完全可复现', () => {
    const run = (): number[] => {
      const st = startPool('daily', { dateKey: '2026-12-29' });
      for (let i = 0; i < 3; i += 1) autoStep(st);
      return st.balls.flatMap((b) => [Number(b.x.toFixed(6)), Number(b.z.toFixed(6)), b.active ? 1 : 0]);
    };
    expect(run()).toEqual(run());
  });

  it('suggestShot + autoStep：托管能进球得分并推进杆数', () => {
    const st = startPool('clear', { shotLimit: 30 });
    const s = suggestShot(st);
    expect(s).not.toBeNull();
    expect(s!.power).toBeGreaterThan(0.3);
    autoStep(st); // 开球
    expect(st.shotCount).toBe(1);
    let pots = 0;
    for (let i = 0; i < 12 && st.phase !== 'ended'; i += 1) {
      const before = st.pocketedCount;
      autoStep(st);
      pots += st.pocketedCount - before;
    }
    expect(pots).toBeGreaterThan(0);
    expect(st.score).toBeGreaterThan(0);
    expect(poolSummary(st).shotCount).toBe(st.shotCount);
  });

  it('autoSolvePool：自动解完一整局（15 球全清或按杆数结算）且结果自洽', () => {
    const st = startPool('clear', { shotLimit: 60 });
    const res = autoSolvePool(st, 60);
    expect(res).not.toBeNull();
    expect(st.phase).toBe('ended');
    expect(res!.ballsPocketed).toBeGreaterThanOrEqual(6);
    expect(res!.shotsUsed).toBeGreaterThanOrEqual(1);
    if (res!.reason === 'cleared') {
      expect(res!.won).toBe(true);
      expect(res!.stars).toBeGreaterThanOrEqual(1);
      expect(st.pocketedCount).toBe(15);
    }
  });

  it('事件队列可被 drainPoolEvents 取空', () => {
    const st = startPool('clear');
    shootPool(st, 0, 0.9);
    settle(st);
    const ev = drainPoolEvents(st);
    expect(ev.length).toBeGreaterThan(0);
    expect(st.events.length).toBe(0);
  });
});