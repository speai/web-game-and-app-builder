import { describe, expect, it } from 'vitest';
import {
  ACE_HOLE_IDS,
  BALL_R,
  COURSE_PAR,
  HOLES,
  HOLE_RADIUS,
  WORLD_PAR,
  advanceGolf,
  angleBetween,
  createGolfState,
  dailyHoleIndex,
  drainGolfEvents,
  finishGolf,
  getHole,
  golfSummary,
  holesForMode,
  localDateKey,
  powerForDistance,
  previewShotGolf,
  shootGolf,
  stepGolf,
  suggestShot,
  type GolfEvent,
  type GolfState,
} from '../src/index';

function settle(state: GolfState, dt = 1 / 60, maxSteps = 1500): GolfState {
  let n = 0;
  while (state.phase === 'rolling' && n < maxSteps) {
    stepGolf(state, dt);
    n += 1;
  }
  return state;
}

function playHoleWithSolution(state: GolfState): GolfState {
  const sol = getHole(state.hole.id).solution;
  for (const s of sol) {
    if (state.phase !== 'aiming') break;
    shootGolf(state, s.angle, s.power);
    settle(state);
    if (state.holeDone) break;
  }
  return state;
}

function collectEvents(state: GolfState, fn: () => void): GolfEvent[] {
  state.events = [];
  fn();
  return drainGolfEvents(state);
}

describe('kernel-golf3d · 关卡与数据', () => {
  it('18 洞 / 3 世界 / 总标准杆 53，id 唯一且索引连续', () => {
    expect(HOLES.length).toBe(18);
    expect(HOLES.map((h) => h.id).filter((v, i, a) => a.indexOf(v) === i).length).toBe(18);
    HOLES.forEach((h, i) => expect(h.index).toBe(i));
    expect(HOLES.filter((h) => h.world === 'garden').length).toBe(6);
    expect(HOLES.filter((h) => h.world === 'island').length).toBe(6);
    expect(HOLES.filter((h) => h.world === 'space').length).toBe(6);
    expect(WORLD_PAR).toEqual({ garden: 16, island: 18, space: 19 });
    expect(COURSE_PAR).toBe(53);
    for (const h of HOLES) {
      expect(h.par).toBeGreaterThanOrEqual(2);
      expect(h.par).toBeLessThanOrEqual(4);
      expect(h.holeRadius).toBeCloseTo(HOLE_RADIUS, 6);
      expect(h.solution.length).toBeGreaterThanOrEqual(1);
      expect(h.solution.length).toBeLessThanOrEqual(h.par);
    }
  });

  it('一杆挑战 9 洞跨三世界且都在 18 洞内', () => {
    expect(ACE_HOLE_IDS.length).toBe(9);
    const worlds = new Set(ACE_HOLE_IDS.map((id) => getHole(id).world));
    expect(worlds.size).toBe(3);
    for (const id of ACE_HOLE_IDS) expect(getHole(id).world).toBeTypeOf('string');
  });

  it('每日球道按日期键确定、范围 0..17 且日期键格式正确', () => {
    expect(localDateKey(new Date(2026, 11, 30))).toBe('2026-12-30');
    expect(localDateKey(new Date(2027, 0, 5))).toBe('2027-01-05');
    const a = dailyHoleIndex('2026-12-30');
    const b = dailyHoleIndex('2026-12-30');
    expect(a).toBe(b);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(18);
    const set = new Set<string>();
    for (let d = 1; d <= 28; d += 1) set.add(String(dailyHoleIndex(`2026-01-${String(d).padStart(2, '0')}`)));
    expect(set.size).toBeGreaterThan(8);
    expect(holesForMode('tour', '2026-12-30').length).toBe(18);
    expect(holesForMode('daily', '2026-12-30')).toEqual([HOLES[a]!.id]);
    expect(holesForMode('ace', '2026-12-30')).toEqual([...ACE_HOLE_IDS]);
  });
});

describe('kernel-golf3d · 参考解法真实物理重放', () => {
  it('18 洞参考解法逐洞重放全部进洞，且每洞不超过标准杆', () => {
    for (const hole of HOLES) {
      const s = createGolfState('tour', { holes: [hole.id] });
      playHoleWithSolution(s);
      const done = s.holeDone;
      expect(done, `${hole.id} should hole out`).toBeTruthy();
      expect(done!.holed, `${hole.id} holed`).toBe(true);
      expect(done!.strokes, `${hole.id} strokes <= par`).toBeLessThanOrEqual(hole.par);
      expect(s.phase, `${hole.id} phase`).toBe('ended');
      expect(s.result?.won).toBe(true);
      expect(s.result?.totalStrokes).toBe(done!.strokes);
    }
  });

  it('一杆挑战 9 洞参考解法首杆全部一杆进洞（ace）', () => {
    for (const id of ACE_HOLE_IDS) {
      const hole = getHole(id);
      const s = createGolfState('tour', { holes: [id] });
      shootGolf(s, hole.solution[0]!.angle, hole.solution[0]!.power);
      settle(s);
      expect(s.holeDone?.holed, `${id} ace`).toBe(true);
      expect(s.holeDone?.strokes, `${id} one stroke`).toBe(1);
      expect(s.holeDone?.ace, `${id} ace flag`).toBe(true);
    }
  });

  it('18 洞巡回按参考解法打完：全 18 洞、低于标准杆、3 星通关', () => {
    const s = createGolfState('tour', { dateKey: '2026-12-30' });
    for (let i = 0; i < 18; i += 1) {
      expect(s.phase).toBe('aiming');
      expect(s.holeIndex).toBe(i);
      playHoleWithSolution(s);
      if (s.phase === 'holed') advanceGolf(s);
    }
    expect(s.phase).toBe('ended');
    const r = s.result!;
    expect(r.reason).toBe('complete');
    expect(r.completed).toBe(true);
    expect(r.won).toBe(true);
    expect(r.holesPlayed).toBe(18);
    expect(r.totalStrokes).toBeLessThan(53);
    expect(r.toPar).toBeLessThanOrEqual(-5);
    expect(r.stars).toBe(3);
    expect(r.birdies).toBe(18);
    expect(r.score).toBeGreaterThan(5000);
  });
});

describe('kernel-golf3d · 基础物理', () => {
  it('garden-1 直线推杆进洞：预览 / 击球 / 结算一致，轨迹真实采样', () => {
    const s = createGolfState('tour', { holes: ['garden-1'] });
    const prev = previewShotGolf(s, 0, 0.63);
    expect(prev.holed).toBe(true);
    expect(prev.holedInOne).toBe(true);
    expect(prev.path.length).toBeGreaterThan(6);
    expect(prev.time).toBeGreaterThan(0.3);
    shootGolf(s, 0, 0.63);
    expect(s.strokes).toBe(1);
    expect(s.phase).toBe('rolling');
    settle(s);
    expect(s.holeDone?.holed).toBe(true);
    expect(s.holeDone?.strokes).toBe(1);
    expect(s.holeDone?.ace).toBe(true);
    // par2 一杆进洞 = 小鸟 300 + ace 奖励 150
    expect(s.score).toBe(450);
    expect(s.result?.won).toBe(true);
    // 单洞巡回低于标准杆 1 杆 → 2 星（3 星需整轮 toPar <= -5）
    expect(s.result?.stars).toBe(2);
  });

  it('力度不足停在草坪、四周边界反弹不越界、确定性可复现', () => {
    const s1 = createGolfState('tour', { holes: ['garden-1'] });
    const s2 = createGolfState('tour', { holes: ['garden-1'] });
    shootGolf(s1, 0, 0.2);
    settle(s1);
    expect(s1.phase).toBe('aiming');
    expect(s1.ball.x).toBeCloseTo(0, 6);
    expect(s1.ball.z).toBeGreaterThan(1.3);
    expect(s1.ball.z).toBeLessThan(1.8);
    expect(s1.totalStrokes).toBe(1);

    // 大角度撞右侧围栏
    shootGolf(s1, 1.3, 0.9);
    const ev = collectEvents(s1, () => {
      settle(s1);
    });
    expect(ev.some((e) => e.type === 'wall')).toBe(true);
    expect(Math.abs(s1.ball.x)).toBeLessThanOrEqual(2.1 - BALL_R + 1e-6);
    expect(Math.abs(s1.ball.z)).toBeLessThanOrEqual(2.9 - BALL_R + 1e-6);

    // 确定性：同角度同力度结果一致
    shootGolf(s2, 0, 0.2);
    settle(s2);
    expect(s2.ball.x).toBeCloseTo(0, 9);
    const s3 = createGolfState('tour', { holes: ['garden-1'] });
    shootGolf(s3, 0, 0.2);
    settle(s3);
    expect(s3.ball.z).toBeCloseTo(s2.ball.z, 9);
    expect(s3.time).toBeCloseTo(s2.time, 9);
  });

  it('步长不变性：1/60 与 1/30 注入 dt 得到相同落点（固定子步 1/240）', () => {
    const a = createGolfState('tour', { holes: ['garden-3'] });
    const b = createGolfState('tour', { holes: ['garden-3'] });
    shootGolf(a, -0.8163, 0.85);
    shootGolf(b, -0.8163, 0.85);
    settle(a, 1 / 60);
    settle(b, 1 / 30);
    expect(Math.hypot(a.ball.x - b.ball.x, a.ball.z - b.ball.z)).toBeLessThan(0.03);
    expect(a.phase).toBe('aiming');
    expect(b.phase).toBe('aiming');
  });

  it('瞄准 / 已结算阶段 stepGolf 不推进物理时间；机关只随滚球时间运动', () => {
    const s = createGolfState('tour', { holes: ['space-2'] });
    expect(s.time).toBe(0);
    stepGolf(s, 0.5);
    expect(s.time).toBe(0);
    shootGolf(s, 0.3, 0.5);
    stepGolf(s, 0.1);
    // dt 被钳制到 0.05s
    expect(s.time).toBeGreaterThan(0.04);
    expect(s.time).toBeLessThan(0.06);
    const t = s.time;
    s.phase = 'aiming';
    stepGolf(s, 0.5);
    expect(s.time).toBe(t);
  });
});

describe('kernel-golf3d · 机关与地形', () => {
  it('风：海岛海滩直线横向风让直线推杆向右偏移', () => {
    const s = createGolfState('tour', { holes: ['island-1'] });
    shootGolf(s, 0, 0.32);
    settle(s);
    expect(s.ball.x).toBeGreaterThan(0.03);
    expect(s.phase).toBe('aiming');
  });

  it('沙坑：滚入沙地触发 sand 事件并快速减速停住', () => {
    const s = createGolfState('tour', { holes: ['island-1'] });
    const events = collectEvents(s, () => {
      shootGolf(s, -0.6, 0.62);
      settle(s);
    });
    expect(events.some((e) => e.type === 'sand')).toBe(true);
    expect(s.phase).toBe('aiming');
    expect(s.ball.x).toBeLessThan(-0.2);
    expect(Math.hypot(s.ball.vx, s.ball.vz)).toBe(0);
  });

  it('水池：落水罚 1 杆、回到击球前位置并继续瞄准', () => {
    const s = createGolfState('tour', { holes: ['island-2'] });
    // 从发球台 (-1.4,2.3) 瞄向右下水池 (1.35,1.6)
    const target = { x: 1.35, z: 1.6 };
    const ang = angleBetween(s.ball, target);
    const events = collectEvents(s, () => {
      shootGolf(s, ang, 0.55);
      settle(s);
    });
    expect(events.some((e) => e.type === 'water')).toBe(true);
    expect(s.phase).toBe('aiming');
    expect(s.strokes).toBe(2);
    expect(s.totalStrokes).toBe(2);
    expect(s.penalties).toBe(1);
    expect(s.ball.x).toBeCloseTo(-1.4, 6);
    expect(s.ball.z).toBeCloseTo(2.3, 6);
    expect(Math.hypot(s.ball.vx, s.ball.vz)).toBe(0);
  });

  it('坡道：garden-6 滚过东坡被推向右，参考解法经坡道进洞', () => {
    const s = createGolfState('tour', { holes: ['garden-6'] });
    shootGolf(s, 0, 0.5);
    settle(s);
    expect(s.ball.x).toBeGreaterThan(0.25);
    const s2 = createGolfState('tour', { holes: ['garden-6'] });
    playHoleWithSolution(s2);
    expect(s2.holeDone?.holed).toBe(true);
  });

  it('弹力柱：space-3 撞柱反弹触发 bumper 事件', () => {
    const s = createGolfState('tour', { holes: ['space-3'] });
    const b0 = s.hole.bumpers[0]!;
    const ang = angleBetween(s.ball, { x: b0.x, z: b0.z });
    const events = collectEvents(s, () => {
      shootGolf(s, ang, 0.7);
      settle(s);
    });
    expect(events.some((e) => e.type === 'bumper')).toBe(true);
  });

  it('移动光墙：space-2 开局正对球洞被光墙挡住并反弹', () => {
    const s = createGolfState('tour', { holes: ['space-2'] });
    const events = collectEvents(s, () => {
      shootGolf(s, 0, 0.55);
      settle(s);
    });
    expect(events.some((e) => e.type === 'mover')).toBe(true);
    expect(s.holeDone?.holed).not.toBe(true);
    expect(s.time).toBeGreaterThan(0.2);
  });

  it('风车：garden-4 正对风车柱被挡下并触发 windmill 事件；斜角时机会进洞', () => {
    const s = createGolfState('tour', { holes: ['garden-4'] });
    const events = collectEvents(s, () => {
      shootGolf(s, 0, 0.58);
      settle(s);
    });
    expect(events.some((e) => e.type === 'windmill')).toBe(true);
    expect(s.holeDone?.holed).not.toBe(true);
    const s2 = createGolfState('tour', { holes: ['garden-4'] });
    playHoleWithSolution(s2);
    expect(s2.holeDone?.holed).toBe(true);
  });

  it('加速带：space-1 踩加速带触发 boost 事件并更远/进洞', () => {
    const s = createGolfState('tour', { holes: ['space-1'] });
    const events = collectEvents(s, () => {
      shootGolf(s, 0, 0.5);
      settle(s);
    });
    expect(events.some((e) => e.type === 'boost')).toBe(true);
    expect(s.holeDone?.holed).toBe(true);
    expect(s.holeDone?.ace).toBe(true);
  });
});

describe('kernel-golf3d · 模式与结算', () => {
  it('每日一洞：同日同洞，打完结算 stars 与 won 正确', () => {
    const key = '2026-12-30';
    const a = createGolfState('daily', { dateKey: key });
    const b = createGolfState('daily', { dateKey: key });
    expect(a.hole.id).toBe(b.hole.id);
    expect(a.holes.length).toBe(1);
    expect(a.hole.id).toBe(HOLES[dailyHoleIndex(key)]!.id);
    playHoleWithSolution(a);
    const r = a.result!;
    expect(a.phase).toBe('ended');
    expect(r.reason).toBe('complete');
    expect(r.won).toBe(true);
    expect(r.stars).toBe(3);
    expect(r.holesPlayed).toBe(1);
    expect(r.totalStrokes).toBe(getHole(a.hole.id).solution.length);
  });

  it('每日一洞：超杆数自动放弃（pickedUp）→ 0 星未胜', () => {
    const s = createGolfState('daily', { dateKey: '2026-12-30' });
    const hole = s.hole;
    // 往空旷处轻推，直到超过 par+4 杆自动放弃
    let guard = 0;
    while (s.phase === 'aiming' && guard < 20) {
      shootGolf(s, 0.4, 0.12);
      settle(s);
      guard += 1;
    }
    expect(s.phase).toBe('ended');
    expect(s.holeDone?.holed).toBe(false);
    expect(s.holeDone?.pickedUp).toBe(true);
    expect(s.holeDone?.strokes).toBe(hole.par + 4);
    expect(s.result?.won).toBe(false);
    expect(s.result?.stars).toBe(0);
  });

  it('一杆挑战：每洞 1 杆，失误即进入下一洞；9 洞全 ace 得 3 星', () => {
    // 失误路径
    const miss = createGolfState('ace', { dateKey: '2026-12-30' });
    expect(miss.holes.length).toBe(9);
    shootGolf(miss, 0, 0.12);
    settle(miss);
    expect(miss.holeDone?.holed).toBe(false);
    expect(miss.holeDone?.strokes).toBe(1);
    expect(miss.phase).toBe('holed');
    advanceGolf(miss);
    expect(miss.holeIndex).toBe(1);
    expect(miss.phase).toBe('aiming');
    expect(miss.aces).toBe(0);

    // 9 洞全 ace
    const run = createGolfState('ace', { dateKey: '2026-12-30' });
    for (let i = 0; i < 9; i += 1) {
      expect(run.phase).toBe('aiming');
      const sol = getHole(run.hole.id).solution[0]!;
      shootGolf(run, sol.angle, sol.power);
      settle(run);
      expect(run.holeDone?.ace).toBe(true);
      if (run.phase === 'holed') advanceGolf(run);
    }
    const r = run.result!;
    expect(run.phase).toBe('ended');
    expect(r.reason).toBe('ace-run');
    expect(r.aces).toBe(9);
    expect(r.bestAceStreak).toBe(9);
    expect(r.stars).toBe(3);
    expect(r.won).toBe(true);
    // par2 ace：小鸟 300 + ace 150 = 450；par3 ace：老鹰 500 + ace 150 = 650
    const expScore = ACE_HOLE_IDS.reduce((a, id) => a + (getHole(id).par === 2 ? 450 : 650), 0);
    expect(r.score).toBe(expScore);
    expect(r.score).toBe(5050);
  });

  it('一杆挑战：落水直接判失误进入下一洞（不额外罚杆）', () => {
    // 使用 island 洞的 ace 集合：island 里 island-3 中央栈桥两侧是水池，瞄向水池
    const s = createGolfState('ace', { holes: ['island-3', 'island-1'] });
    const target = { x: -1.55, z: 0.1 };
    const ang = angleBetween(s.ball, target);
    shootGolf(s, ang, 0.6);
    settle(s);
    expect(s.events.some((e) => e.type === 'water')).toBe(true);
    expect(s.holeDone?.holed).toBe(false);
    expect(s.holeDone?.strokes).toBe(1);
    expect(s.phase).toBe('holed');
  });

  it('巡回中途退出：reason=quit / 0 星 / 未完成', () => {
    const s = createGolfState('tour');
    playHoleWithSolution(s);
    expect(s.phase).toBe('holed');
    advanceGolf(s);
    expect(s.holeIndex).toBe(1);
    finishGolf(s);
    expect(s.phase).toBe('ended');
    expect(s.result?.reason).toBe('quit');
    expect(s.result?.quit).toBe(true);
    expect(s.result?.won).toBe(false);
    expect(s.result?.stars).toBe(0);
    expect(s.result?.completed).toBe(false);
    expect(s.result?.holesPlayed).toBe(1);
  });

  it('water 罚杆达到上限也会 pickedUp 结束当前洞', () => {
    const s = createGolfState('tour', { holes: ['island-2', 'island-1'] });
    const hole = s.hole;
    const target = { x: 1.35, z: 1.6 };
    const ang = angleBetween(s.ball, target);
    let guard = 0;
    while (s.phase === 'aiming' && guard < 12) {
      shootGolf(s, ang, 0.55);
      settle(s);
      guard += 1;
    }
    expect(s.holeDone?.holed).toBe(false);
    expect(s.holeDone?.pickedUp).toBe(true);
    expect(s.holeDone?.strokes).toBe(hole.par + 4);
    expect(s.phase).toBe('holed');
  });
});

describe('kernel-golf3d · 提示 / 托管 / 预览', () => {
  it('发球台提示直接采用参考解法首杆，且物理预览判定进洞', () => {
    for (const id of ['garden-1', 'garden-4', 'island-1', 'space-6']) {
      const s = createGolfState('tour', { holes: [id] });
      const sug = suggestShot(s)!;
      const sol = getHole(id).solution[0]!;
      expect(sug.angle).toBeCloseTo(sol.angle, 6);
      expect(sug.power).toBeCloseTo(sol.power, 6);
      expect(sug.candidates).toBe(1);
      if (id !== 'space-6') expect(sug.predictedHoled).toBe(true);
    }
  });

  it('偏离发球台后通用求解器仍能接管：自动连续击球完成 garden-1', () => {
    const s = createGolfState('tour', { holes: ['garden-1'] });
    shootGolf(s, 0.55, 0.35);
    settle(s);
    expect(s.phase).toBe('aiming');
    expect(s.holeDone).toBeNull();
    let guard = 0;
    while (s.phase === 'aiming' && guard < 8) {
      const sug = suggestShot(s);
      expect(sug).toBeTruthy();
      expect(sug!.candidates).toBeGreaterThan(1);
      expect(Number.isFinite(sug!.angle)).toBe(true);
      expect(sug!.power).toBeGreaterThanOrEqual(0.15);
      expect(sug!.power).toBeLessThanOrEqual(1);
      shootGolf(s, sug!.angle, sug!.power);
      settle(s);
      guard += 1;
    }
    expect(s.holeDone?.holed).toBe(true);
    expect(s.totalStrokes).toBeLessThanOrEqual(5);
  });

  it('预览：进洞杆与不进洞杆的 holed / 轨迹长度区分明显', () => {
    const s = createGolfState('tour', { holes: ['garden-1'] });
    const good = previewShotGolf(s, 0, 0.63);
    const weak = previewShotGolf(s, 0, 0.2);
    expect(good.holed).toBe(true);
    expect(weak.holed).toBe(false);
    expect(good.path.length).toBeGreaterThan(weak.path.length);
    expect(weak.restAt.z).toBeGreaterThan(good.restAt.z);
    expect(weak.restDist).toBeGreaterThan(1.5);
  });

  it('预测落水：island-2 瞄向水池 preview 标记 water=true', () => {
    const s = createGolfState('tour', { holes: ['island-2'] });
    const ang = angleBetween(s.ball, { x: 1.35, z: 1.6 });
    const prev = previewShotGolf(s, ang, 0.55);
    expect(prev.water).toBe(true);
    expect(prev.holed).toBe(false);
  });

  it('powerForDistance 单调递增且落在合法力度区间；suggestShot 非瞄准阶段返回 null', () => {
    const p1 = powerForDistance(1.2);
    const p2 = powerForDistance(4.4);
    const p3 = powerForDistance(8.5);
    expect(p1).toBeLessThan(p2);
    expect(p2).toBeLessThan(p3);
    expect(p1).toBeGreaterThanOrEqual(0.08);
    expect(p3).toBeLessThanOrEqual(1);
    const s = createGolfState('tour', { holes: ['garden-1'] });
    shootGolf(s, 0, 0.5);
    expect(suggestShot(s)).toBeNull();
    expect(golfSummary(s).phase).toBe('rolling');
  });
});