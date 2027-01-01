import { describe, expect, it } from 'vitest';
import { proveSolvable, validateLevel, timeBonusScore, BASE_CLEAR_SCORE, STAR_PICKUP_SCORE } from '@games3d/level';
import {
  advanceTiltMaze,
  BALL_RADIUS,
  CAMPAIGN_LEVEL_COUNT,
  CAMPAIGN_LEVEL_META,
  campaignLevel,
  collectedCount,
  createTiltMaze,
  decodeTiltReplay,
  elapsedMs,
  encodeTiltReplay,
  flipperBridgeRemainMs,
  isFlipperHole,
  levelCellList,
  makeTiltCommand,
  moverPose,
  normalizeTilt,
  potentialStars,
  quantizeTilt,
  retryTiltMaze,
  runTiltReplay,
  stepTiltMaze,
  TILT_KERNEL_VERSION,
  TILT_TICK_MS,
  tiltStateHash,
  TIME_ATTACK_BASE_MS,
  TIME_ATTACK_FALL_PENALTY_MS,
  TIME_ATTACK_LEVEL_BONUS_MS,
  verifyTiltReplay,
  type TiltMazeState,
} from '../src/index.js';
import { CAMPAIGN_LEVEL_SOURCES } from '../src/levels.js';

function hold(state: TiltMazeState, x: number, z: number, ticks: number) {
  let s = state;
  const all: string[] = [];
  for (let i = 0; i < ticks; i += 1) {
    const r = stepTiltMaze(s, [makeTiltCommand(x, z)]);
    s = r.state;
    for (const e of r.events) all.push(e.type);
  }
  return { state: s, events: all };
}

describe('kernel-tilt-maze · 战役关卡集', () => {
  it('12 关，3 主题各 4 关，全部通过结构校验 + 可解性证明', () => {
    expect(TILT_KERNEL_VERSION).toBe('0.12.0');
    expect(CAMPAIGN_LEVEL_COUNT).toBe(12);
    expect(CAMPAIGN_LEVEL_META).toHaveLength(12);
    const ids = new Set<string>();
    const themeCount = [0, 0, 0];
    for (let i = 0; i < CAMPAIGN_LEVEL_COUNT; i += 1) {
      const src = CAMPAIGN_LEVEL_SOURCES[i]!;
      const res = validateLevel(src, { requireSolvable: true });
      expect(res.ok, `level ${i + 1} ${src.id}: ${res.errors.join('; ')}`).toBe(true);
      const lv = res.level!;
      expect(proveSolvable(lv).solvable).toBe(true);
      expect(lv.stars.length).toBeGreaterThanOrEqual(3);
      expect(ids.has(lv.id)).toBe(false);
      ids.add(lv.id);
      themeCount[lv.theme] = (themeCount[lv.theme] ?? 0) + 1;
    }
    expect(themeCount).toEqual([4, 4, 4]);
    // 机关覆盖：翻板 / 移动挡板 / 传送带 / 深坑 都出现在关卡里
    const levels = Array.from({ length: CAMPAIGN_LEVEL_COUNT }, (_, i) => campaignLevel(i));
    expect(levels.filter((l) => l.flippers.length > 0).length).toBeGreaterThanOrEqual(5);
    expect(levels.filter((l) => l.movers.length > 0).length).toBeGreaterThanOrEqual(5);
    expect(levels.filter((l) => l.conveyors.length > 0).length).toBeGreaterThanOrEqual(3);
    expect(levels.filter((l) => l.pits.length > 0).length).toBeGreaterThanOrEqual(4);
  });

  it('levelCellList 汇总与网格一致', () => {
    const lv = campaignLevel(0);
    const cells = levelCellList(lv);
    expect(cells.walls.length).toBeGreaterThan(0);
    expect(cells.floors.length + cells.walls.length + cells.pits.length + cells.conveyors.length + cells.flippers.length).toBe(lv.width * lv.height);
    expect(cells.stars).toHaveLength(3);
    expect(cells.goal).toEqual(lv.goal);
    expect(cells.floors.filter((c) => c.col === lv.start.col && c.row === lv.start.row)).toHaveLength(1);
    expect(cells.floors.filter((c) => c.col === lv.goal.col && c.row === lv.goal.row)).toHaveLength(1);
  });
});

describe('kernel-tilt-maze · 基础运动与倾斜量化', () => {
  it('创建关卡：球在起点、phase=playing、初始无分数', () => {
    const s = createTiltMaze({ mode: 'campaign', levelIndex: 0 });
    const lv = campaignLevel(0);
    expect(s.phase).toBe('playing');
    expect(s.ball).toEqual({ x: lv.start.col, z: lv.start.row, vx: 0, vz: 0 });
    expect(s.score).toBe(0);
    expect(s.timeLeftMs).toBe(-1);
    expect(elapsedMs(s)).toBe(0);
  });

  it('无倾斜球不动；向右满倾斜球向右加速', () => {
    let s = createTiltMaze({ mode: 'campaign', levelIndex: 0 });
    for (let i = 0; i < 30; i += 1) s = stepTiltMaze(s, []).state;
    expect(s.ball.x).toBe(campaignLevel(0).start.col);
    expect(s.ball.z).toBe(campaignLevel(0).start.row);
    const { state } = hold(createTiltMaze({ mode: 'campaign', levelIndex: 0 }), 1, 0, 20);
    expect(state.ball.vx).toBeGreaterThan(3);
    expect(state.ball.x).toBeGreaterThan(campaignLevel(0).start.col + 0.2);
    expect(state.tilt.x).toBe(1);
  });

  it('倾斜量化：clamp[-1,1]、1/32 步长、对角线总长度 ≤ 1', () => {
    expect(quantizeTilt(5)).toBe(1);
    expect(quantizeTilt(-5)).toBe(-1);
    expect(quantizeTilt(0.3)).toBe(Math.round(0.3 * 32) / 32);
    const d = normalizeTilt(1, 1);
    expect(Math.hypot(d.x, d.z)).toBeLessThanOrEqual(1.0001);
    expect(d.x).toBeGreaterThan(0.6);
    expect(d.x).toBe(d.z);
    const n = normalizeTilt(0.1, -0.2);
    expect(n.x * 32).toBeCloseTo(3, 6);
    expect(n.z * 32).toBeCloseTo(-6, 6);
    expect(makeTiltCommand(9, -9).x).toBeLessThanOrEqual(1);
  });
});

describe('kernel-tilt-maze · 碰撞、星星、终点与评星', () => {
  it('撞墙反弹：球不会穿墙，速度反向并衰减', () => {
    // 第 1 关第 1 行：起点 (1,1) 向右到右侧边界墙（col 8）
    let s = createTiltMaze({ mode: 'campaign', levelIndex: 0 });
    let bounced = false;
    let maxX = 0;
    for (let i = 0; i < 180; i += 1) {
      const r = stepTiltMaze(s, [makeTiltCommand(1, 0)]);
      s = r.state;
      if (r.events.some((e) => e.type === 'bounce')) bounced = true;
      maxX = Math.max(maxX, s.ball.x);
      // 碰撞后也不应进入墙内
      expect(s.ball.x).toBeLessThanOrEqual(8 - 0.5 - BALL_RADIUS + 1e-6);
    }
    expect(bounced).toBe(true);
    expect(maxX).toBeGreaterThan(6.5);
  });

  it('拾取星星：位掩码、分数 +250、star 事件', () => {
    const start = createTiltMaze({ mode: 'campaign', levelIndex: 0 });
    const lv = campaignLevel(0);
    // 第 1 关第一颗星在 (7,1)（起点右侧同行）
    const starCell = lv.stars[0]!;
    expect(starCell).toEqual({ col: 7, row: 1 });
    // 球放到星星左侧 0.42 格处，向右轻推
    const s0: TiltMazeState = { ...start, ball: { x: starCell.col - 0.42, z: starCell.row, vx: 2.5, vz: 0 } };
    const r = stepTiltMaze(s0, [makeTiltCommand(1, 0)]);
    expect(r.events.some((e) => e.type === 'star' && e.index === 0)).toBe(true);
    expect(r.state.collected & 1).toBe(1);
    expect(r.state.score).toBe(STAR_PICKUP_SCORE);
    expect(collectedCount(r.state)).toBe(1);
    // 再走一 tick 不会重复拾取
    const r2 = stepTiltMaze(r.state, []);
    expect(r2.events.filter((e) => e.type === 'star')).toHaveLength(0);
    expect(r2.state.score).toBe(STAR_PICKUP_SCORE);
  });

  it('终点：未集齐只给 1 星；集齐 3 颗给 3 星并加通关分与时间奖励', () => {
    const lv = campaignLevel(0);
    const base = createTiltMaze({ mode: 'campaign', levelIndex: 0 });
    // 终点 (7,7)：把球放在终点正上方 0.4 格，向下推入
    const near = (s: TiltMazeState): TiltMazeState => ({ ...s, ball: { x: lv.goal.col, z: lv.goal.row - 0.4, vx: 0, vz: 1.5 } });
    const r1 = stepTiltMaze(near({ ...base, tick: 60, runTicks: 60 }), [makeTiltCommand(0, 1)]);
    expect(r1.state.phase).toBe('won');
    expect(r1.state.endReason).toBe('goal');
    expect(r1.events.find((e) => e.type === 'goal')?.index).toBe(1); // 0 颗星 → 1 星
    const elapsed = elapsedMs(r1.state);
    expect(r1.state.score).toBe(BASE_CLEAR_SCORE + timeBonusScore(lv.parMs, elapsed));
    expect(r1.state.levelsCleared).toBe(1);

    const r3 = stepTiltMaze(near({ ...base, collected: 0b111, score: 750, tick: 60, runTicks: 60 }), [makeTiltCommand(0, 1)]);
    expect(r3.state.phase).toBe('won');
    expect(r3.events.find((e) => e.type === 'goal')?.index).toBe(3);
    expect(r3.state.score).toBe(750 + BASE_CLEAR_SCORE + timeBonusScore(lv.parMs, elapsedMs(r3.state)));
    // 2 颗星 → 2 星
    const r2 = stepTiltMaze(near({ ...base, collected: 0b011, score: 500, tick: 60, runTicks: 60 }), [makeTiltCommand(0, 1)]);
    expect(r2.events.find((e) => e.type === 'goal')?.index).toBe(2);
    expect(potentialStars({ ...base, collected: 0b011 })).toBe(2);
    expect(potentialStars({ ...base, collected: 0b111 })).toBe(3);
    expect(potentialStars(base)).toBe(1);
  });

  it('won 状态不再步进（幂等）', () => {
    const lv = campaignLevel(0);
    const base = createTiltMaze({ mode: 'campaign', levelIndex: 0 });
    const near: TiltMazeState = { ...base, ball: { x: lv.goal.col, z: lv.goal.row - 0.4, vx: 0, vz: 1.5 } };
    const won = stepTiltMaze(near, [makeTiltCommand(0, 1)]).state;
    expect(won.phase).toBe('won');
    const after = stepTiltMaze(won, [makeTiltCommand(1, 0)]);
    expect(after.state).toBe(won);
    expect(after.events).toHaveLength(0);
  });
});

describe('kernel-tilt-maze · 机关', () => {
  it('深坑：落入即 lost/pit（战役）并发 fall 事件', () => {
    // 第 2 关有坑 (5,1)
    const base = createTiltMaze({ mode: 'campaign', levelIndex: 1 });
    const s0: TiltMazeState = { ...base, ball: { x: 5, z: 0.8, vx: 0, vz: 1.2 } };
    const r = stepTiltMaze(s0, [makeTiltCommand(0, 1)]);
    expect(r.state.phase).toBe('lost');
    expect(r.state.endReason).toBe('pit');
    expect(r.state.falls).toBe(1);
    expect(r.events.some((e) => e.type === 'fall')).toBe(true);
    // 重试后回到起点、分数回退到基数
    const retry = retryTiltMaze({ ...r.state, score: 999 }, 250);
    expect(retry.phase).toBe('playing');
    expect(retry.ball.x).toBe(campaignLevel(1).start.col);
    expect(retry.score).toBe(250);
    expect(retry.collected).toBe(0);
    expect(retry.tick).toBe(0);
  });

  it('传送带把静止的球往前推（第 2 关 (4,3) 是 >）', () => {
    const base = createTiltMaze({ mode: 'campaign', levelIndex: 1 });
    let s: TiltMazeState = { ...base, ball: { x: 4, z: 3, vx: 0, vz: 0 } };
    for (let i = 0; i < 6; i += 1) s = stepTiltMaze(s, []).state;
    expect(s.ball.vx).toBeGreaterThan(0.5);
    expect(s.ball.x).toBeGreaterThan(4.02);
  });

  it('翻板：桥面闭合时可站立，空洞时段落在上面即落坑', () => {
    // 第 3 关翻板在 (4,4)，period 3600 phase 0：桥面 [0, 1980)，空洞 [1980, 3600)
    const lv = campaignLevel(2);
    expect(lv.flippers[0]).toEqual({ col: 4, row: 4 });
    expect(isFlipperHole(lv, 0)).toBe(false);
    expect(isFlipperHole(lv, 1980)).toBe(true);
    expect(isFlipperHole(lv, 3599)).toBe(true);
    expect(isFlipperHole(lv, 3600)).toBe(false);
    expect(flipperBridgeRemainMs(lv, 0)).toBeCloseTo(1980, 6);
    expect(flipperBridgeRemainMs(lv, 2000)).toBe(-1);

    const base = createTiltMaze({ mode: 'campaign', levelIndex: 2 });
    const onFlipper = (tick: number): TiltMazeState => ({ ...base, tick, runTicks: tick, ball: { x: 4, z: 4, vx: 0, vz: 0 }, flipperWasHole: isFlipperHole(lv, (tick * 1000) / 60) });
    // tick 10（ms≈166.7）：桥面 → 安全
    const safe = stepTiltMaze(onFlipper(10), []);
    expect(safe.state.phase).toBe('playing');
    // tick 125（ms≈2083）：空洞 → 落坑
    const hole = stepTiltMaze(onFlipper(125), []);
    expect(hole.state.phase).toBe('lost');
    expect(hole.state.endReason).toBe('pit');
    expect(hole.events.some((e) => e.type === 'fall')).toBe(true);
  });

  it('移动挡板：三角波位姿 + 相遇反弹并推球', () => {
    // 第 5 关挡板：base (2,3) axis x range 4 period 2600
    const lv = campaignLevel(4);
    const m = lv.movers[0]!;
    expect(m).toMatchObject({ col: 2, row: 3, axis: 'x', range: 4, periodMs: 2600 });
    expect(moverPose(m, 0).cx).toBeCloseTo(2, 6);
    expect(moverPose(m, 650).cx).toBeCloseTo(4, 6);
    expect(moverPose(m, 1300).cx).toBeCloseTo(6, 6);
    expect(moverPose(m, 1950).cx).toBeCloseTo(4, 6);
    expect(moverPose(m, 2600).cx).toBeCloseTo(2, 6);
    expect(moverPose(m, 300).svx).toBeGreaterThan(0);
    expect(moverPose(m, 1500).svx).toBeLessThan(0);
    expect(moverPose(m, 300).svz).toBe(0);

    const base = createTiltMaze({ mode: 'campaign', levelIndex: 4 });
    // tick 0 时挡板在 cx=2（x∈[1.82,2.18], z∈[2.62,3.38]）；球从右侧 x=2.45 向左冲
    const s0: TiltMazeState = { ...base, ball: { x: 2.45, z: 3, vx: -3, vz: 0 } };
    const r = stepTiltMaze(s0, []);
    expect(r.events.some((e) => e.type === 'mover-hit')).toBe(true);
    expect(r.state.ball.vx).toBeGreaterThan(0); // 被挡板撞回右侧
    expect(r.state.ball.x).toBeGreaterThanOrEqual(2.18 + BALL_RADIUS - 1e-6);
  });
});

describe('kernel-tilt-maze · 三模式流转', () => {
  it('战役：过关 → advance 进入下一关；最后一关 → cleared', () => {
    const lv = campaignLevel(0);
    const base = createTiltMaze({ mode: 'campaign', levelIndex: 0 });
    const near: TiltMazeState = { ...base, collected: 0b111, score: 750, ball: { x: lv.goal.col, z: lv.goal.row - 0.4, vx: 0, vz: 1.5 } };
    const won = stepTiltMaze(near, [makeTiltCommand(0, 1)]).state;
    expect(won.phase).toBe('won');
    const next = advanceTiltMaze(won);
    expect(next.phase).toBe('playing');
    expect(next.levelIndex).toBe(1);
    expect(next.level.id).toBe('garden-watercourse');
    expect(next.ball.x).toBe(campaignLevel(1).start.col);
    expect(next.collected).toBe(0);
    expect(next.score).toBe(won.score);
    expect(next.tick).toBe(0);
    expect(next.levelsCleared).toBe(1);

    // 最后一关
    const lastLv = campaignLevel(CAMPAIGN_LEVEL_COUNT - 1);
    const lastBase = createTiltMaze({ mode: 'campaign', levelIndex: CAMPAIGN_LEVEL_COUNT - 1 });
    const lastNear: TiltMazeState = { ...lastBase, collected: 0b111, ball: { x: lastLv.goal.col, z: lastLv.goal.row - 0.35, vx: 0, vz: 1.5 } };
    const lastWon = stepTiltMaze(lastNear, [makeTiltCommand(0, 1)]).state;
    expect(lastWon.phase, `goal=${JSON.stringify(lastLv.goal)}`).toBe('won');
    const cleared = advanceTiltMaze(lastWon);
    expect(cleared.phase).toBe('cleared');
    expect(cleared.endReason).toBe('all-clear');
    // 非 won 状态 advance 无效果
    expect(advanceTiltMaze(base)).toBe(base);
  });

  it('限时挑战：计时递减、落坑扣 4s 并重生、过关 +6s、时间耗尽 timeup', () => {
    const base = createTiltMaze({ mode: 'time-attack', levelIndex: 0 });
    expect(base.timeLeftMs).toBe(TIME_ATTACK_BASE_MS);
    let s = base;
    for (let i = 0; i < 60; i += 1) s = stepTiltMaze(s, []).state;
    expect(TIME_ATTACK_BASE_MS - s.timeLeftMs).toBeCloseTo(1000, 3);
    expect(s.timeLeftMs).toBeLessThan(TIME_ATTACK_BASE_MS);

    // 落坑：第 2 关 (5,1) 坑；限时模式换成第 2 关构造
    const lv2 = campaignLevel(1);
    const ta2: TiltMazeState = { ...s, level: lv2, levelIndex: 1, ball: { x: 5, z: 0.8, vx: 0, vz: 1.2 }, timeLeftMs: 20000 };
    const fell = stepTiltMaze(ta2, [makeTiltCommand(0, 1)]);
    expect(fell.state.phase).toBe('playing');
    expect(fell.state.falls).toBe(1);
    expect(fell.state.timeLeftMs).toBeCloseTo(20000 - 1000 / 60 - TIME_ATTACK_FALL_PENALTY_MS, 2);
    expect(fell.state.ball).toEqual({ x: lv2.start.col, z: lv2.start.row, vx: 0, vz: 0 });
    expect(fell.events.some((e) => e.type === 'fall' && e.respawn === 1 || e.type === 'fall')).toBe(true);

    // 时间耗尽
    const almost: TiltMazeState = { ...s, timeLeftMs: 5 };
    const up = stepTiltMaze(almost, []);
    expect(up.state.phase).toBe('lost');
    expect(up.state.endReason).toBe('timeup');
    expect(up.events.some((e) => e.type === 'time-up')).toBe(true);

    // 过关 → advance：+6s、分数保留、下一关
    const lv = campaignLevel(0);
    const near: TiltMazeState = { ...s, timeLeftMs: 30000, score: 1500, collected: 0b111, ball: { x: lv.goal.col, z: lv.goal.row - 0.4, vx: 0, vz: 1.5 } };
    const won = stepTiltMaze(near, [makeTiltCommand(0, 1)]).state;
    expect(won.phase).toBe('won');
    const adv = advanceTiltMaze(won);
    expect(adv.phase).toBe('playing');
    expect(adv.levelIndex).toBe(1);
    expect(adv.timeLeftMs).toBeCloseTo(won.timeLeftMs + TIME_ATTACK_LEVEL_BONUS_MS, 6);
    expect(adv.score).toBe(won.score);
    expect(adv.levelsCleared).toBe(1);
    // 上限 60s
    const capped = advanceTiltMaze({ ...won, timeLeftMs: 58000 });
    expect(capped.timeLeftMs).toBe(60000);
  });

  it('每日谜题：同日期同关卡、确定性状态；advance 无下一关', () => {
    const a = createTiltMaze({ mode: 'daily', dateKey: '2026-12-27' });
    const b = createTiltMaze({ mode: 'daily', dateKey: '2026-12-27' });
    expect(a.level.id).toBe('daily-2026-12-27');
    expect(a.level.tiles).toEqual(b.level.tiles);
    expect(tiltStateHash(a)).toBe(tiltStateHash(b));
    const ra = hold(a, 1, 0.5, 30);
    const rb = hold(b, 1, 0.5, 30);
    expect(tiltStateHash(ra.state)).toBe(tiltStateHash(rb.state));
    expect(advanceTiltMaze({ ...a, phase: 'won', endReason: 'goal' }).levelIndex).toBe(0);
  });
});

describe('kernel-tilt-maze · 确定性回放', () => {
  it('同命令序列 → 同哈希；encode → decode → runTiltReplay 校验通过；篡改哈希失败', () => {
    let s = createTiltMaze({ mode: 'campaign', levelIndex: 0 });
    const cmds: Array<{ t: number; ix: number; iz: number }> = [];
    const seq: Array<[number, number, number]> = [
      [1, 0, 40],
      [0.6, 0.5, 30],
      [0, 1, 25],
      [-0.5, 0.5, 30],
      [0, 0, 15],
      [1, 0, 35],
    ];
    for (const [x, z, n] of seq) {
      const c = normalizeTilt(x, z);
      cmds.push({ t: s.tick, ix: Math.round(c.x * 32), iz: Math.round(c.z * 32) });
      for (let i = 0; i < n; i += 1) s = stepTiltMaze(s, [makeTiltCommand(x, z)]).state;
    }
    expect(s.tick).toBeGreaterThan(40);
    expect(s.tick).toBeLessThanOrEqual(175);
    expect(s.ball.x).not.toBe(campaignLevel(0).start.col);
    const json = encodeTiltReplay(s, cmds);
    const replay = decodeTiltReplay(json);
    expect(replay).not.toBeNull();
    const replayed = runTiltReplay(replay!);
    expect(tiltStateHash(replayed)).toBe(tiltStateHash(s));
    const v = verifyTiltReplay(json);
    expect(v.ok).toBe(true);
    expect(tiltStateHash(v.state!)).toBe(tiltStateHash(s));
    // 篡改哈希
    const bad = JSON.parse(json) as { hash: string };
    bad.hash = '00000000';
    expect(verifyTiltReplay(JSON.stringify(bad)).ok).toBe(false);
    // 非法输入
    expect(decodeTiltReplay('not json')).toBeNull();
    expect(decodeTiltReplay(JSON.stringify({ v: 2 }))).toBeNull();
    expect(decodeTiltReplay(JSON.stringify({ v: 1, mode: 'campaign', levelIndex: 0, dateKey: '', ticks: 10, cmds: [{ t: 0, ix: 999, iz: 0 }] }))).toBeNull();
  });

  it('哈希覆盖 ball/tilt/score/phase 等可变字段', () => {
    const a = createTiltMaze({ mode: 'campaign', levelIndex: 0 });
    const b = stepTiltMaze(a, [makeTiltCommand(1, 0)]).state;
    expect(tiltStateHash(a)).not.toBe(tiltStateHash(b));
    expect(tiltStateHash({ ...a, score: 1 })).not.toBe(tiltStateHash(a));
    expect(TILT_TICK_MS).toBeCloseTo(16.6667, 3);
  });
});
describe('kernel-tilt-maze · Studio 玩法参数（0.8.0）', () => {
  it('默认配置与 0.7.0 行为一致', () => {
    const s = createTiltMaze({ mode: 'time-attack' });
    expect(s.tiltPower).toBe(1);
    expect(s.timeBaseMs).toBe(TIME_ATTACK_BASE_MS);
    expect(s.timeBonusMs).toBe(TIME_ATTACK_LEVEL_BONUS_MS);
    expect(s.timeCapMs).toBe(60_000);
    expect(s.timeLeftMs).toBe(TIME_ATTACK_BASE_MS);
  });

  it('timeBaseMs / timeBonusMs 控制初始时间、过关加时与上限，并正确钳制', () => {
    const s = createTiltMaze({ mode: 'time-attack', timeBaseMs: 30_000, timeBonusMs: 9_000 });
    expect(s.timeBaseMs).toBe(30_000);
    expect(s.timeBonusMs).toBe(9_000);
    expect(s.timeLeftMs).toBe(30_000);
    expect(s.timeCapMs).toBe(45_000);
    const won = { ...s, phase: 'won' as const, endReason: 'goal' as const, timeLeftMs: 40_000 };
    const next = advanceTiltMaze(won);
    expect(next.timeLeftMs).toBe(45_000);
    // 未到上限时按 timeBonusMs 增加
    const low = advanceTiltMaze({ ...won, timeLeftMs: 20_000 });
    expect(low.timeLeftMs).toBe(29_000);

    const big = createTiltMaze({ mode: 'time-attack', timeBaseMs: 60_000, timeBonusMs: 3_000 });
    expect(big.timeCapMs).toBe(75_000);
    expect(big.timeLeftMs).toBe(60_000);

    const lo = createTiltMaze({ mode: 'time-attack', timeBaseMs: 1, timeBonusMs: -5, timeCapMs: 1 });
    expect(lo.timeBaseMs).toBe(15_000);
    expect(lo.timeBonusMs).toBe(0);
    expect(lo.timeCapMs).toBe(30_000);
    expect(lo.timeLeftMs).toBe(15_000);
    const hi = createTiltMaze({ mode: 'time-attack', timeBaseMs: 999_000, timeBonusMs: 999_000, timeCapMs: 999_000 });
    expect(hi.timeBaseMs).toBe(120_000);
    expect(hi.timeBonusMs).toBe(30_000);
    expect(hi.timeCapMs).toBe(180_000);
    // 非限时模式 timeLeftMs 仍为 -1
    expect(createTiltMaze({ mode: 'campaign', timeBaseMs: 30_000 }).timeLeftMs).toBe(-1);
  });

  it('tiltPower 放大倾斜加速度且钳制在 0.5–2', () => {
    const a = createTiltMaze({ mode: 'campaign', levelIndex: 0 });
    const b = createTiltMaze({ mode: 'campaign', levelIndex: 0, tiltPower: 1.3 });
    const ra = hold(a, 1, 0, 6);
    const rb = hold(b, 1, 0, 6);
    expect(Math.abs(rb.state.ball.vx)).toBeGreaterThan(Math.abs(ra.state.ball.vx));
    expect(b.tiltPower).toBe(1.3);
    expect(createTiltMaze({ mode: 'campaign', tiltPower: 9 }).tiltPower).toBe(2);
    expect(createTiltMaze({ mode: 'campaign', tiltPower: 0.01 }).tiltPower).toBe(0.5);
    // 新字段不破坏回放哈希与默认值重放
    const replay = encodeTiltReplay(a, []);
    expect(verifyTiltReplay(replay).ok).toBe(true);
  });
});
