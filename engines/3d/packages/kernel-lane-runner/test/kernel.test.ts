import { describe, expect, it } from 'vitest';
import {
  ReplayRecorder,
  runReplay3D,
  type StepResult3D,
} from '@games3d/core';
import {
  COMBO_STEP,
  FIRST_OBSTACLE_AT,
  HURDLE_CLEAR_Y,
  JUMP_VELOCITY,
  LANE_X,
  MAGNET_MS,
  MAX_MULTIPLIER,
  MIN_GAP_M,
  SLIDE_MS,
  SURGE_MS,
  SURGE_SPEED_MUL,
  TICK_MS,
  TICK_RATE,
  checksumOf,
  createInitialState,
  dispatchCommand,
  laneRunnerKernel,
  multiplier,
  nextRng,
  resolveConfig,
  spawnAhead,
  tickState,
  totalScore,
  type CoinItem,
  type LaneRunnerCommand,
  type LaneRunnerConfig,
  type LaneRunnerEvent,
  type LaneRunnerState,
  type Obstacle,
} from '../src/index.js';

interface RunResult {
  state: LaneRunnerState;
  events: LaneRunnerEvent[];
}

/** 手动构造一个「不自动生成障碍 / 道具」的干净状态，便于精确摆放实体 */
function craft(overrides: Partial<LaneRunnerState> = {}, config: LaneRunnerConfig = {}): LaneRunnerState {
  const base = createInitialState(7, config);
  return {
    ...base,
    ...overrides,
    spawner: {
      ...base.spawner,
      nextObstacleAt: 99999,
      nextPowerAt: -1,
      ...(overrides.spawner ?? {}),
    },
    obstacles: overrides.obstacles ?? [],
    coinItems: overrides.coinItems ?? [],
    powerItems: overrides.powerItems ?? [],
  };
}

function run(state: LaneRunnerState, ticks: number, onTick?: (tick: number, current: LaneRunnerState) => LaneRunnerCommand[]): RunResult {
  const events: LaneRunnerEvent[] = [];
  let s = state;
  for (let i = 0; i < ticks; i += 1) {
    if (s.over) break;
    const cmds = onTick ? onTick(i, s) : [];
    for (const cmd of cmds) {
      const r = dispatchCommand(s, cmd);
      s = r.state;
      events.push(...r.events);
    }
    if (s.over) break;
    const t = tickState(s, TICK_MS);
    s = t.state;
    events.push(...t.events);
  }
  return { state: s, events };
}

function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === 'object') {
    for (const value of Object.values(obj as Record<string, unknown>)) deepFreeze(value);
    Object.freeze(obj);
  }
  return obj;
}

const ob = (kind: Obstacle['kind'], lane: Obstacle['lane'], at: number, id = 1): Obstacle => ({ id, kind, lane, at, resolved: false });
const coin = (lane: CoinItem['lane'], at: number, y = 0, id = 1): CoinItem => ({ id, lane, at, y });

describe('lane-runner · 初始状态与配置', () => {
  it('默认配置：无尽 / 标准 / 中间车道 / 无道具倒计时', () => {
    const s = createInitialState(42);
    expect(s.lane).toBe(1);
    expect(s.dist).toBe(0);
    expect(s.speed).toBeCloseTo(16.5, 5);
    expect(s.theme).toBe(0);
    expect(s.timeLeftMs).toBe(-1);
    expect(s.shield).toBe(0);
    expect(s.over).toBe(false);
    expect(s.config.mode).toBe('endless');
    expect(s.spawner.nextObstacleAt).toBe(FIRST_OBSTACLE_AT);
    expect(s.spawner.nextPowerAt).toBeGreaterThan(0);
    expect(s.obstacles).toEqual([]);
  });

  it('模式 / 难度 / 选项解析正确', () => {
    const relaxed = createInitialState(1, { difficulty: 'relaxed' });
    const intense = createInitialState(1, { difficulty: 'intense' });
    expect(relaxed.speed).toBeCloseTo(16.5 * 0.9, 5);
    expect(intense.speed).toBeCloseTo(16.5 * 1.12, 5);
    const rush = createInitialState(1, { mode: 'time-rush' });
    expect(rush.timeLeftMs).toBe(60000);
    expect(rush.speed).toBeCloseTo(20, 5);
    const daily = createInitialState(1, { mode: 'daily', dailyKey: '2026-12-27' });
    expect(daily.config.dailyKey).toBe('2026-12-27');
    const assisted = createInitialState(1, { assistShield: true });
    expect(assisted.shield).toBe(1);
    const noPower = createInitialState(1, { powerUps: false });
    expect(noPower.spawner.nextPowerAt).toBe(-1);
    expect(resolveConfig({ rushSeconds: 0 }).rushSeconds).toBe(60);
    expect(resolveConfig({ rushSeconds: 9999 }).rushSeconds).toBe(600);
    expect(resolveConfig({ rushSeconds: 45 }).rushSeconds).toBe(45);
    expect(LANE_X).toEqual([-2.2, 0, 2.2]);
  });

  it('种子为 0 时仍使用非零 rng；不同种子产生不同随机序列', () => {
    const a = createInitialState(0);
    expect(a.rng).toBeGreaterThan(0);
    const r1 = nextRng(1);
    const r2 = nextRng(1);
    expect(r1).toEqual(r2);
    expect(nextRng(2).value).not.toBe(r1.value);
  });
});

describe('lane-runner · 确定性 / 不可变 / 校验和', () => {
  it('同种子同命令 → 状态完全相同；不同种子生成布局不同', () => {
    const a = run(createInitialState(123, { mode: 'daily', dailyKey: '2026-12-27' }), 150);
    const b = run(createInitialState(123, { mode: 'daily', dailyKey: '2026-12-27' }), 150);
    expect(checksumOf(a.state)).toBe(checksumOf(b.state));
    expect(JSON.stringify(a.state)).toBe(JSON.stringify(b.state));
    expect(a.state.obstacles.length).toBeGreaterThan(0);
    const c = run(createInitialState(124, { mode: 'daily', dailyKey: '2026-12-27' }), 150);
    expect(c.state.obstacles.map((o) => o.at)).not.toEqual(a.state.obstacles.map((o) => o.at));
    expect(checksumOf(c.state)).not.toBe(checksumOf(a.state));
  });

  it('dispatch / tick 不修改传入状态（深冻结也不抛错）', () => {
    const s0 = createInitialState(5);
    const frozen = deepFreeze(s0);
    const afterDispatch = dispatchCommand(frozen, { type: 'lane-left' });
    expect(afterDispatch.state.lane).toBe(0);
    expect(s0.lane).toBe(1);
    const frozen2 = deepFreeze(afterDispatch.state);
    const beforeTick = JSON.stringify(afterDispatch.state);
    const afterTick = tickState(frozen2, TICK_MS);
    expect(afterTick.state.tick).toBe(1);
    expect(JSON.stringify(frozen2)).toBe(beforeTick);
    expect(afterDispatch.state.tick).toBe(0);
    expect(afterTick.state.obstacles).not.toBe(afterDispatch.state.obstacles);
  });

  it('checksum 在状态变化后改变且为 8 位十六进制', () => {
    const a = createInitialState(9);
    const b = tickState(a, TICK_MS).state;
    expect(checksumOf(a)).toMatch(/^[0-9a-f]{8}$/);
    expect(checksumOf(b)).not.toBe(checksumOf(a));
    expect(laneRunnerKernel.checksum(b)).toBe(checksumOf(b));
  });

  it('总分 = 动作分 + floor(距离 × 0.5)', () => {
    const s = craft({ dist: 12.9, score: 35 });
    expect(totalScore(s)).toBe(35 + 6);
    expect(laneRunnerKernel.score(s)).toBe(41);
  });
});

describe('lane-runner · 换道 / 跳跃 / 滑铲', () => {
  it('换道在 0..2 之间钳制，越界不再产生事件', () => {
    const s = createInitialState(1);
    const r1 = dispatchCommand(s, { type: 'lane-left' });
    expect(r1.state.lane).toBe(0);
    expect(r1.events.map((e) => e.type)).toEqual(['lane']);
    const r2 = dispatchCommand(r1.state, { type: 'lane-left' });
    expect(r2.state.lane).toBe(0);
    expect(r2.events).toEqual([]);
    const r3 = dispatchCommand(r2.state, { type: 'lane-right' });
    expect(r3.state.lane).toBe(1);
    const r4 = dispatchCommand(r3.state, { type: 'lane-right' });
    expect(r4.state.lane).toBe(2);
    const r5 = dispatchCommand(r4.state, { type: 'lane-right' });
    expect(r5.state.lane).toBe(2);
    expect(r5.events).toEqual([]);
  });

  it('跳跃只能在地面触发；滞空后落回地面并发出 land', () => {
    const j = dispatchCommand(craft(), { type: 'jump' });
    expect(j.state.grounded).toBe(false);
    expect(j.state.vy).toBe(JUMP_VELOCITY);
    expect(j.events.map((e) => e.type)).toEqual(['jump']);
    const again = dispatchCommand(j.state, { type: 'jump' });
    expect(again.events).toEqual([]);
    let cur = j.state;
    let landTick = -1;
    for (let i = 0; i < 60; i += 1) {
      const r = tickState(cur, TICK_MS);
      cur = r.state;
      if (r.events.some((e) => e.type === 'land')) {
        landTick = i + 1;
        break;
      }
    }
    // 约 0.68s ≈ 41 帧落地
    expect(landTick).toBeGreaterThan(38);
    expect(landTick).toBeLessThan(45);
    const rest = run(cur, 20);
    expect(rest.state.grounded).toBe(true);
    expect(rest.state.y).toBe(0);
    expect(rest.state.vy).toBe(0);
  });

  it('滑铲持续 SLIDE_MS 后结束并发出 slide-end', () => {
    const sl = dispatchCommand(craft(), { type: 'slide' });
    expect(sl.state.sliding).toBe(true);
    expect(sl.state.slideMs).toBe(SLIDE_MS);
    expect(sl.events.map((e) => e.type)).toEqual(['slide']);
    const ticks = Math.ceil(SLIDE_MS / TICK_MS) + 1;
    const out = run(sl.state, ticks);
    expect(out.state.sliding).toBe(false);
    expect(out.events.some((e) => e.type === 'slide-end')).toBe(true);
  });

  it('滑铲中起跳会取消滑铲；空中按滑铲会快速下落并在落地后自动滑铲', () => {
    const sl = dispatchCommand(craft(), { type: 'slide' }).state;
    const j = dispatchCommand(sl, { type: 'jump' });
    expect(j.state.sliding).toBe(false);
    expect(j.state.slideMs).toBe(0);

    const j2 = dispatchCommand(craft(), { type: 'jump' }).state;
    const s2 = dispatchCommand(j2, { type: 'slide' });
    expect(s2.state.slideQueued).toBe(true);
    expect(s2.state.vy).toBeLessThan(0);
    const out = run(s2.state, 30);
    const landIdx = out.events.findIndex((e) => e.type === 'land');
    const slideIdx = out.events.findIndex((e) => e.type === 'slide' && e.data?.queued === true);
    expect(landIdx).toBeGreaterThanOrEqual(0);
    expect(slideIdx).toBe(landIdx + 1);
    expect(out.state.sliding).toBe(true);
    // 快速下落：从第 1 帧开始算，远小于正常滞空的 41 帧
    expect(landIdx + 1).toBeLessThan(25);
  });
});

describe('lane-runner · 障碍判定', () => {
  it('实心路障同车道命中 → 终局（hit + gameover），之后 tick 不再变化', () => {
    const s = craft({ obstacles: [ob('block', 1, 1.2)] });
    const out = run(s, 30);
    expect(out.state.over).toBe(true);
    expect(out.state.endReason).toBe('hit');
    const types = out.events.map((e) => e.type);
    expect(types).toContain('hit');
    expect(types[types.length - 1]).toBe('gameover');
    expect(out.events.find((e) => e.type === 'gameover')?.data?.reason).toBe('hit');
    const after = tickState(out.state, TICK_MS);
    expect(after.state).toBe(out.state);
    expect(after.events).toEqual([]);
    expect(dispatchCommand(out.state, { type: 'jump' }).state).toBe(out.state);
  });

  it('矮栏：站立会撞，跳到 HURDLE_CLEAR_Y 以上可越过并得分', () => {
    const hit = run(craft({ obstacles: [ob('hurdle', 1, 3.0)] }), 30);
    expect(hit.state.over).toBe(true);

    const start = craft({ obstacles: [ob('hurdle', 1, 3.0)] });
    const out = run(start, 40, (i) => (i === 0 ? [{ type: 'jump' }] : []));
    expect(out.state.over).toBe(false);
    expect(out.state.dodges).toBe(1);
    expect(out.events.some((e) => e.type === 'dodge' && e.data?.kind === 'hurdle')).toBe(true);
    expect(out.state.score).toBeGreaterThanOrEqual(10);
    expect(out.state.combo).toBe(1);
    expect(HURDLE_CLEAR_Y).toBeGreaterThan(0.6);
  });

  it('横梁：滑铲可穿过；站立或起跳都会撞', () => {
    const slideStart = dispatchCommand(craft({ obstacles: [ob('beam', 1, 3.0)] }), { type: 'slide' }).state;
    const cleared = run(slideStart, 20);
    expect(cleared.state.over).toBe(false);
    expect(cleared.events.some((e) => e.type === 'dodge' && e.data?.kind === 'beam')).toBe(true);

    const standing = run(craft({ obstacles: [ob('beam', 1, 3.0)] }), 30);
    expect(standing.state.over).toBe(true);

    const jumping = run(craft({ obstacles: [ob('beam', 1, 3.0)] }), 30, (i) => (i === 0 ? [{ type: 'jump' }] : []));
    expect(jumping.state.over).toBe(true);
  });

  it('换到空车道即可躲开（不触发擦身，因为隔了 2 条道）', () => {
    const s = craft({ obstacles: [ob('block', 0, 2.0)] });
    const out = run(s, 25, (i) => (i === 0 ? [{ type: 'lane-right' }] : []));
    expect(out.state.lane).toBe(2);
    expect(out.state.over).toBe(false);
    expect(out.state.nearMisses).toBe(0);
    expect(out.state.dodges).toBe(0);
    expect(out.state.obstacles[0]?.resolved).toBe(true);
  });

  it('护盾抵消一次撞击并进入短暂无敌，连击清零', () => {
    const s = craft({ shield: 1, combo: 12, obstacles: [ob('block', 1, 1.2), ob('block', 1, 2.6, 2)] });
    const out = run(s, 12);
    expect(out.state.over).toBe(false);
    expect(out.state.shield).toBe(0);
    expect(out.state.combo).toBe(0);
    expect(out.state.invulnMs).toBeGreaterThan(0);
    expect(out.events.some((e) => e.type === 'shield-break')).toBe(true);
    expect(out.events.some((e) => e.type === 'hit')).toBe(false);
    // 无敌期内第二个路障不造成伤害
    expect(out.state.obstacles.every((o) => o.resolved)).toBe(true);
  });

  it('护盾最多叠加 2 层；护盾道具拾取发出 shield-gain', () => {
    const s = craft({ shield: 1, powerItems: [{ id: 1, kind: 'shield', lane: 1, at: 0.6 }] });
    const out = run(s, 6);
    expect(out.state.shield).toBe(2);
    expect(out.events.some((e) => e.type === 'shield-gain' && e.data?.shield === 2)).toBe(true);

    const s2 = craft({ shield: 2, powerItems: [{ id: 1, kind: 'shield', lane: 1, at: 0.6 }] });
    expect(run(s2, 6).state.shield).toBe(2);
  });
});

describe('lane-runner · 金币 / 磁铁 / 擦身 / 连击 / 疾风', () => {
  it('同车道地面金币：收集 / 加分 / 连击 / 疾风槽 / coin 事件', () => {
    const s = craft({ coinItems: [coin(1, 1.0)] });
    const out = run(s, 6);
    expect(out.state.coins).toBe(1);
    expect(out.state.score).toBe(10);
    expect(out.state.combo).toBe(1);
    expect(out.state.surge).toBeCloseTo(0.035, 6);
    const ev = out.events.find((e) => e.type === 'coin');
    expect(ev?.data?.score).toBe(10);
    expect(ev?.at?.[1]).toBeCloseTo(0.95, 5);
  });

  it('其它车道的金币不会被吃到（除非磁铁 / 疾风）', () => {
    const plain = run(craft({ coinItems: [coin(0, 1.0)] }), 8);
    expect(plain.state.coins).toBe(0);

    const magnet = run(craft({ magnetMs: 1000, coinItems: [coin(0, 1.5)] }), 8);
    expect(magnet.state.coins).toBe(1);
    const ev = magnet.events.find((e) => e.type === 'coin');
    expect(ev?.data?.pulled).toBe(true);

    const surge = run(craft({ surgeMs: 1000, coinItems: [coin(2, 1.5)] }), 8);
    expect(surge.state.coins).toBe(1);
    // 疾风期间得分翻倍
    expect(surge.state.score).toBe(20);
  });

  it('弧线金币需要跳到一定高度才能吃到', () => {
    const ground = run(craft({ coinItems: [coin(1, 1.0, 1.45)] }), 8);
    expect(ground.state.coins).toBe(0);
    const jump = run(craft({ coinItems: [coin(1, 1.15, 1.45)] }), 10, (i) => (i === 0 ? [{ type: 'jump' }] : []));
    expect(jump.state.coins).toBe(1);
  });

  it('磁铁道具：拾取后持续 MAGNET_MS，期间吸金币，到时发出 magnet-end', () => {
    const s = craft({ powerItems: [{ id: 1, kind: 'magnet', lane: 1, at: 0.6 }] });
    const picked = run(s, 5);
    expect(picked.state.magnetMs).toBeGreaterThan(MAGNET_MS - 100);
    expect(picked.events.some((e) => e.type === 'magnet-start')).toBe(true);
    const ticks = Math.ceil(MAGNET_MS / TICK_MS) + 2;
    const ended = run(picked.state, ticks);
    expect(ended.state.magnetMs).toBe(0);
    expect(ended.events.some((e) => e.type === 'magnet-end')).toBe(true);
  });

  it('擦身（Near Miss）：相邻车道障碍经过时加分 / 加连击 / 充能；可关闭；疾风期间不触发', () => {
    const out = run(craft({ obstacles: [ob('block', 0, 1.0)] }), 8);
    expect(out.state.nearMisses).toBe(1);
    expect(out.state.combo).toBe(1);
    expect(out.state.score).toBe(15);
    expect(out.state.surge).toBeCloseTo(0.05, 6);
    const ev = out.events.find((e) => e.type === 'near-miss');
    expect(ev?.data?.lane).toBe(0);
    expect(ev?.data?.score).toBe(15);

    const off = run(craft({ obstacles: [ob('block', 0, 1.0)] }, { nearMiss: false }), 8);
    expect(off.state.nearMisses).toBe(0);
    expect(off.events.some((e) => e.type === 'near-miss')).toBe(false);

    const surged = run(craft({ surgeMs: 1000, obstacles: [ob('block', 0, 1.0)] }), 8);
    expect(surged.state.nearMisses).toBe(0);
  });

  it('连击倍率：每 8 连击 +1、最高 ×5；跨档时发 combo-milestone 且奖励按倍率结算', () => {
    const s = craft({ combo: COMBO_STEP - 1, coinItems: [coin(1, 1.0)] });
    expect(multiplier(s)).toBe(1);
    const out = run(s, 6);
    expect(out.state.combo).toBe(COMBO_STEP);
    expect(multiplier(out.state)).toBe(2);
    // 第 8 次奖励按当时的 x1 结算，随后连击升到 8 进入 x2
    expect(out.state.score).toBe(10);
    const ms = out.events.find((e) => e.type === 'combo-milestone');
    expect(ms?.data).toMatchObject({ combo: 8, multiplier: 2 });
    const next = run(craft({ combo: 8, coinItems: [coin(1, 1.0)] }), 6);
    expect(next.state.score).toBe(20);
    expect(next.state.combo).toBe(9);
    expect(multiplier(craft({ combo: 1000 }))).toBe(MAX_MULTIPLIER);
    expect(multiplier(craft({ combo: 31 }))).toBe(4);
    expect(multiplier(craft({ combo: 32 }))).toBe(5);
  });

  it('疾风槽满自动触发疾风冲刺：无敌 / 撞碎障碍 / 加速 / 到时结束', () => {
    const s = craft({ surge: 0.98, coinItems: [coin(1, 1.0)] });
    const triggered = run(s, 6);
    expect(triggered.events.some((e) => e.type === 'surge-start')).toBe(true);
    expect(triggered.state.surgeMs).toBeGreaterThan(SURGE_MS - 120);
    expect(triggered.state.dashes).toBe(1);
    expect(triggered.state.surge).toBeLessThan(0.1);

    // 疾风期间撞路障：撞碎得分、不终局、速度 ×1.26
    const active = craft({ surgeMs: 3000, obstacles: [ob('block', 1, 1.2)] });
    const smashed = run(active, 6);
    expect(smashed.state.over).toBe(false);
    expect(smashed.events.some((e) => e.type === 'smash')).toBe(true);
    const expectedRamp = (16.5 + (smashed.state.elapsedMs / 1000) * 0.24) * 1.0;
    expect(smashed.state.speed).toBeCloseTo(expectedRamp * SURGE_SPEED_MUL, 4);
    expect(smashed.state.score).toBeGreaterThanOrEqual(60);

    // 结束
    const ticks = Math.ceil(SURGE_MS / TICK_MS) + 2;
    const ended = run(craft({ surgeMs: 100 }), ticks);
    expect(ended.state.surgeMs).toBe(0);
    expect(ended.events.some((e) => e.type === 'surge-end')).toBe(true);
    expect(ended.state.speed).toBeLessThan(expectedRamp * SURGE_SPEED_MUL);
  });

  it('手动 surge 命令只在槽满时生效', () => {
    const notReady = dispatchCommand(craft({ surge: 0.5 }), { type: 'surge' });
    expect(notReady.events).toEqual([]);
    const ready = dispatchCommand(craft({ surge: 1 }), { type: 'surge' });
    expect(ready.events.map((e) => e.type)).toEqual(['surge-start']);
    expect(ready.state.surgeMs).toBe(SURGE_MS);
  });
});

describe('lane-runner · 主题 / 模式 / 回放', () => {
  it('主题随距离推进并循环（无尽 420m 一段）', () => {
    const s1 = craft({ dist: 419.95, speed: 30 });
    const out = run(s1, 4);
    expect(out.state.theme).toBe(1);
    expect(out.events.some((e) => e.type === 'theme' && e.data?.theme === 1)).toBe(true);

    const s2 = craft({ dist: 1259.9, speed: 30, theme: 2 });
    const out2 = run(s2, 10);
    expect(out2.state.theme).toBe(0);
    expect(out2.events.some((e) => e.type === 'theme' && e.data?.theme === 0)).toBe(true);
  });

  it('计时冲刺：10 秒提醒一次，时间归零终局 reason=time', () => {
    const warn = run(craft({ timeLeftMs: 10010 }, { mode: 'time-rush' }), 1);
    expect(warn.events.some((e) => e.type === 'time-warning')).toBe(true);
    const ended = run(craft({ timeLeftMs: 5 }, { mode: 'time-rush' }), 2);
    expect(ended.state.over).toBe(true);
    expect(ended.state.endReason).toBe('time');
    expect(ended.events.find((e) => e.type === 'gameover')?.data?.reason).toBe('time');
    // 非计时模式不会终局
    const endless = run(craft({ timeLeftMs: 5 }, { mode: 'endless' }), 2);
    expect(endless.state.over).toBe(false);
  });

  it('计时冲刺：吃金币加时，但不超过上限', () => {
    const s = craft({ timeLeftMs: 30000, coinItems: [coin(1, 1.0)] }, { mode: 'time-rush' });
    const out = run(s, 6);
    expect(out.state.coins).toBe(1);
    // 6 帧 ≈ 100ms 倒计时 + 180ms 加时 ≈ 30080
    expect(out.state.timeLeftMs).toBeGreaterThan(30050);
    expect(out.state.timeLeftMs).toBeLessThan(30100);
    const capped = run(craft({ timeLeftMs: 60000, coinItems: [coin(1, 1.0)] }, { mode: 'time-rush' }), 6);
    expect(capped.state.coins).toBe(1);
    expect(capped.state.timeLeftMs).toBeLessThanOrEqual(60000);
    // 已经在上限时，加时不会让时间超过 rushSeconds 上限（只抵掉本帧倒计时）
    expect(capped.state.timeLeftMs).toBeGreaterThan(59890);
  });

  it('每日挑战：同 seed + 同日期 → 完全相同；配置随状态保存', () => {
    const cfg: LaneRunnerConfig = { mode: 'daily', dailyKey: '2026-12-27', difficulty: 'standard' };
    const a = run(createInitialState(20261227, cfg), 220);
    const b = run(createInitialState(20261227, cfg), 220);
    expect(a.state.config.dailyKey).toBe('2026-12-27');
    expect(a.state.config.mode).toBe('daily');
    expect(a.state.obstacles).toEqual(b.state.obstacles);
    expect(a.state.coinItems).toEqual(b.state.coinItems);
    expect(checksumOf(a.state)).toBe(checksumOf(b.state));
  });

  it('回放：ReplayRecorder 记录的命令重放后与直接运行 checksum 一致', () => {
    const seed = 777;
    const config: LaneRunnerConfig = { mode: 'endless', difficulty: 'standard' };
    const recorder = new ReplayRecorder<LaneRunnerCommand>({
      kernelId: laneRunnerKernel.id,
      kernelVersion: laneRunnerKernel.version,
      seed,
      config,
      tickRate: TICK_RATE,
    });
    let state = laneRunnerKernel.createInitialState(seed, config);
    const script: Record<number, LaneRunnerCommand[]> = {
      0: [{ type: 'lane-left' }],
      12: [{ type: 'jump' }],
      30: [{ type: 'lane-right' }, { type: 'lane-right' }],
      55: [{ type: 'slide' }],
      90: [{ type: 'jump' }, { type: 'slide' }],
      140: [{ type: 'lane-left' }],
      200: [{ type: 'jump' }],
      260: [{ type: 'lane-right' }],
    };
    // 回放语义：跑到最后一个已记录输入的 tick（含）为止
    const totalTicks = 261;
    for (let tick = 0; tick < totalTicks; tick += 1) {
      const cmds = script[tick] ?? [];
      if (cmds.length) recorder.record(tick, cmds);
      for (const c of cmds) {
        const r = laneRunnerKernel.dispatch(state, c);
        state = r.state;
        if (laneRunnerKernel.isTerminal(state)) break;
      }
      if (laneRunnerKernel.isTerminal(state)) break;
      const r = laneRunnerKernel.tick?.(state, 1000 / TICK_RATE) as StepResult3D<LaneRunnerState, LaneRunnerEvent>;
      state = r.state;
    }
    const replay = runReplay3D(recorder.toLog(), laneRunnerKernel, { maxTicks: totalTicks });
    expect(replay.checksum).toBe(laneRunnerKernel.checksum(state));
    expect(replay.terminal).toBe(laneRunnerKernel.isTerminal(state));
    expect(replay.state.tick).toBe(state.tick);
    expect(replay.state.score).toBe(state.score);
  });

  it('长跑 6000 帧不抛错，状态字段始终为有限数', () => {
    const out = run(createInitialState(31), 6000, (i) => (i % 90 === 0 ? [{ type: 'lane-left' }] : i % 90 === 45 ? [{ type: 'lane-right' }] : []));
    const s = out.state;
    for (const v of [s.dist, s.speed, s.y, s.vy, s.surge, s.surgeMs, s.magnetMs, s.score]) expect(Number.isFinite(v)).toBe(true);
    expect(s.tick).toBeGreaterThan(0);
    expect(s.obstacles.length).toBeLessThan(60);
    expect(s.coinItems.length).toBeLessThan(80);
  });
});

describe('lane-runner · 生成器公平性与统计', () => {
  it('spawnAhead 确定性：两个相同状态生成完全相同的实体', () => {
    const a = createInitialState(555, { mode: 'endless' });
    const b = createInitialState(555, { mode: 'endless' });
    spawnAhead(a, a.config);
    spawnAhead(b, b.config);
    expect(a.obstacles).toEqual(b.obstacles);
    expect(a.coinItems).toEqual(b.coinItems);
    expect(a.powerItems).toEqual(b.powerItems);
    expect(a.spawner).toEqual(b.spawner);
  });

  it('公平性不变量：整排门只有 hurdle×3 或 beam×3；双障碍留空道；门不连续；金币不在实心路障里', () => {
    const cfg = resolveConfig({ mode: 'endless' });
    const s = createInitialState(2026, { mode: 'endless' });
    const obstacles: Obstacle[] = [];
    const coins: CoinItem[] = [];
    for (let step = 0; step < 80; step += 1) {
      spawnAhead(s, cfg);
      obstacles.length = 0;
      obstacles.push(...s.obstacles);
      coins.length = 0;
      coins.push(...s.coinItems);
      s.dist += 36;
      s.elapsedMs += 1400;
      s.speed = 30;
    }
    expect(obstacles.length).toBeGreaterThan(80);
    expect(coins.length).toBeGreaterThan(200);

    const byAt = new Map<number, Obstacle[]>();
    for (const o of obstacles) {
      const list = byAt.get(o.at) ?? [];
      list.push(o);
      byAt.set(o.at, list);
    }
    const gates: number[] = [];
    for (const [at, list] of byAt) {
      const lanes = new Set(list.map((o) => o.lane));
      expect(lanes.size).toBe(list.length);
      if (list.length === 3) {
        const kinds = new Set(list.map((o) => o.kind));
        expect(kinds.size).toBe(1);
        const only = [...kinds][0];
        expect(only === 'hurdle' || only === 'beam').toBe(true);
        gates.push(at);
      }
      if (list.length === 2) expect(lanes.size).toBe(2);
      expect(list.length).toBeLessThanOrEqual(3);
    }
    gates.sort((x, y) => x - y);
    expect(gates.length).toBeGreaterThan(0);
    for (let i = 1; i < gates.length; i += 1) expect((gates[i] as number) - (gates[i - 1] as number)).toBeGreaterThanOrEqual(24);

    const ats = [...byAt.keys()].sort((x, y) => x - y);
    for (let i = 1; i < ats.length; i += 1) expect((ats[i] as number) - (ats[i - 1] as number)).toBeGreaterThanOrEqual(7.0);
    expect(MIN_GAP_M).toBeGreaterThanOrEqual(10);

    const blocks = obstacles.filter((o) => o.kind === 'block');
    let coinTrap = 0;
    for (const c of coins) {
      if (c.y > 0) continue;
      for (const b of blocks) if (c.lane === b.lane && Math.abs(c.at - b.at) < 1.0) coinTrap += 1;
    }
    expect(coinTrap).toBe(0);
  });

  it('道具按间隔生成、护盾与磁铁交替；关闭道具后不再生成', () => {
    const cfg = resolveConfig({ mode: 'endless' });
    const s = createInitialState(88, { mode: 'endless' });
    const seen: Array<{ kind: string; at: number }> = [];
    for (let step = 0; step < 30; step += 1) {
      spawnAhead(s, cfg);
      for (const p of s.powerItems) seen.push({ kind: p.kind, at: p.at });
      s.dist += 36;
      s.elapsedMs += 1400;
      s.speed = 30;
    }
    const unique = [...new Map(seen.map((p) => [p.at, p])).values()];
    expect(unique.length).toBeGreaterThanOrEqual(3);
    const kinds = unique.map((p) => p.kind);
    for (let i = 1; i < kinds.length; i += 1) expect(kinds[i]).not.toBe(kinds[i - 1]);

    const off = createInitialState(88, { mode: 'endless', powerUps: false });
    const cfgOff = resolveConfig({ mode: 'endless', powerUps: false });
    for (let step = 0; step < 10; step += 1) {
      spawnAhead(off, cfgOff);
      off.dist += 36;
      off.elapsedMs += 1400;
      off.speed = 30;
    }
    expect(off.powerItems).toEqual([]);
  });

  it('连续门之间一定有普通图案间隔（allowGates 逻辑）', () => {
    const s = createInitialState(404, { mode: 'endless' });
    const cfg = s.config;
    const gates: number[] = [];
    const allAts: number[] = [];
    for (let step = 0; step < 60; step += 1) {
      spawnAhead(s, cfg);
      s.dist += 40;
      s.elapsedMs += 2000;
      s.speed = 32;
    }
    const byAt = new Map<number, Obstacle[]>();
    for (const o of s.obstacles) {
      // 注意：s.obstacles 会被后续 tick 清理，这里只看当前存活部分即可
      allAts.push(o.at);
      const arr = byAt.get(o.at) ?? [];
      arr.push(o);
      byAt.set(o.at, arr);
    }
    for (const [at, list] of byAt) if (list.length === 3) gates.push(at);
    gates.sort((a, b) => a - b);
    expect(allAts.length).toBeGreaterThan(0);
    for (let i = 1; i < gates.length; i += 1) expect((gates[i] as number) - (gates[i - 1] as number)).toBeGreaterThanOrEqual(24);
  });
});