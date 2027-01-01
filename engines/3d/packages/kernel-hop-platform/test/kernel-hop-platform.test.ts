import { describe, expect, it } from 'vitest';
import { PLATFORM_LEVEL_PACK } from '@games3d/level';
import {
  HOP_BUFFER_MS,
  HOP_DAILY_MS,
  HOP_KERNEL_VERSION,
  HOP_PLAYER_R,
  HOP_SPRING_V,
  HOP_STEP_MS,
  createHopState,
  drainHopEvents,
  hopAutoInput,
  hopDailySeed,
  localDateKey,
  startHopPlatform,
  stepHopPlatform,
  type HopInput,
  type HopState,
} from '../src/index.js';

const IDLE: HopInput = { left: false, right: false, jump: false };

function runAuto(state: HopState, maxMs = 120_000): HopState {
  let t = 0;
  while (state.phase === 'playing' && t < maxMs) {
    stepHopPlatform(state, HOP_STEP_MS, hopAutoInput(state));
    t += HOP_STEP_MS;
  }
  return state;
}

describe('kernel-hop-platform 基础', () => {
  it('创建初始状态：idle、版本 0.11.0、无随机/时钟依赖', () => {
    const s = createHopState(42);
    expect(s.version).toBe(HOP_KERNEL_VERSION);
    expect(HOP_KERNEL_VERSION).toBe('0.12.0');
    expect(s.phase).toBe('idle');
    expect(s.seed).toBe(42);
  });

  it('开局关卡：解析 ASCII 关卡、玩家站在起点平台上、发出 levelStart', () => {
    const s = createHopState();
    startHopPlatform(s, { mode: 'level', levelIndex: 0 });
    expect(s.phase).toBe('playing');
    expect(s.mode).toBe('level');
    expect(s.levelId).toBe('garden-1');
    expect(s.world).toBe(0);
    expect(s.player.grounded).toBe(true);
    expect(s.player.y).toBeCloseTo(HOP_PLAYER_R + 0.01, 5);
    expect(s.totalStars).toBeGreaterThanOrEqual(3);
    const ev = drainHopEvents(s);
    expect(ev[0]?.type).toBe('levelStart');
    expect(drainHopEvents(s)).toEqual([]);
  });

  it('左右输入改变水平速度与朝向；松手减速停止', () => {
    const s = createHopState();
    startHopPlatform(s, { mode: 'level', levelIndex: 0 });
    for (let i = 0; i < 12; i += 1) stepHopPlatform(s, HOP_STEP_MS, { left: false, right: true, jump: false });
    expect(s.player.vx).toBeGreaterThan(3);
    expect(s.player.facing).toBe(1);
    for (let i = 0; i < 20; i += 1) stepHopPlatform(s, HOP_STEP_MS, IDLE);
    expect(Math.abs(s.player.vx)).toBeLessThan(0.1);
  });

  it('跳跃缓冲与土狼时间：落地前提前按跳可在落地瞬间起跳', () => {
    const s = createHopState();
    startHopPlatform(s, { mode: 'level', levelIndex: 0 });
    // 原地起跳
    stepHopPlatform(s, HOP_STEP_MS, { left: false, right: false, jump: true });
    expect(s.player.grounded).toBe(false);
    expect(s.player.vy).toBeGreaterThan(8);
    drainHopEvents(s);
    // 下落接近地面时提前按跳（上升沿）→ 落地后自动再次起跳
    while (s.player.vy > 0 || s.player.y > HOP_PLAYER_R + 0.35) stepHopPlatform(s, HOP_STEP_MS, { left: false, right: false, jump: true });
    stepHopPlatform(s, HOP_STEP_MS, { left: false, right: false, jump: false });
    stepHopPlatform(s, HOP_STEP_MS, { left: false, right: false, jump: true });
    for (let i = 0; i < 8 && s.player.vy <= 0; i += 1) stepHopPlatform(s, HOP_STEP_MS, { left: false, right: false, jump: true });
    expect(s.player.grounded).toBe(false);
    expect(HOP_BUFFER_MS).toBeGreaterThan(HOP_STEP_MS);
  });

  it('二段跳：空中再按一次跳可额外获得一次上升，次数用尽后不再生效', () => {
    const s = createHopState();
    startHopPlatform(s, { mode: 'level', levelIndex: 0 });
    stepHopPlatform(s, HOP_STEP_MS, { left: false, right: false, jump: true });
    for (let i = 0; i < 10; i += 1) stepHopPlatform(s, HOP_STEP_MS, { left: false, right: false, jump: true });
    stepHopPlatform(s, HOP_STEP_MS, { left: false, right: false, jump: false });
    stepHopPlatform(s, HOP_STEP_MS, { left: false, right: false, jump: true });
    expect(s.stats.doubleJumps).toBe(1);
    expect(s.player.jumpsLeft).toBe(0);
    expect(s.player.vy).toBeGreaterThan(6);
  });

  it('关闭二段跳选项后空中不再有二段跳', () => {
    const s = createHopState();
    startHopPlatform(s, { mode: 'level', levelIndex: 0, allowDoubleJump: false });
    stepHopPlatform(s, HOP_STEP_MS, { left: false, right: false, jump: true });
    for (let i = 0; i < 10; i += 1) stepHopPlatform(s, HOP_STEP_MS, { left: false, right: false, jump: true });
    const vyBefore = s.player.vy;
    stepHopPlatform(s, HOP_STEP_MS, { left: false, right: false, jump: false });
    stepHopPlatform(s, HOP_STEP_MS, { left: false, right: false, jump: true });
    expect(s.stats.doubleJumps).toBe(0);
    expect(s.player.vy).toBeLessThan(vyBefore);
  });

  it('掉落判定：关卡模式坠落后 ended/fall 且结算 rating=0', () => {
    const s = createHopState();
    startHopPlatform(s, { mode: 'level', levelIndex: 0 });
    // 一直向左走出起点平台
    for (let i = 0; i < 240 && s.phase === 'playing'; i += 1) stepHopPlatform(s, HOP_STEP_MS, { left: true, right: false, jump: false });
    expect(s.phase).toBe('ended');
    expect(s.endReason).toBe('fall');
    expect(s.rating).toBe(0);
    expect(drainHopEvents(s).some((e) => e.type === 'fall')).toBe(true);
  });

  it('关卡超时：ended/timeout', () => {
    const s = createHopState();
    startHopPlatform(s, { mode: 'level', levelIndex: 0 });
    for (let i = 0; i < 60 * 200 && s.phase === 'playing'; i += 1) stepHopPlatform(s, HOP_STEP_MS, IDLE);
    expect(s.phase).toBe('ended');
    expect(s.endReason).toBe('timeout');
  });
});

describe('kernel-hop-platform 12 关自动托管通关', () => {
  for (let i = 0; i < PLATFORM_LEVEL_PACK.length; i += 1) {
    it(`关卡 ${i + 1} ${PLATFORM_LEVEL_PACK[i]!.id} 可自动托管通关并拿到 1–3 星`, () => {
      const s = createHopState(7);
      startHopPlatform(s, { mode: 'level', levelIndex: i });
      runAuto(s, 150_000);
      expect(s.phase, `${s.levelId} reason=${s.endReason} pos=${s.player.x.toFixed(2)},${s.player.y.toFixed(2)} maxRow=${s.maxRow}`).toBe('ended');
      expect(s.endReason, `${s.levelId} pos=${s.player.x.toFixed(2)},${s.player.y.toFixed(2)} maxRow=${s.maxRow}`).toBe('clear');
      expect(s.rating).toBeGreaterThanOrEqual(1);
      expect(s.rating).toBeLessThanOrEqual(3);
      expect(s.score).toBeGreaterThanOrEqual(1100);
      expect(s.clearTimeMs).toBeGreaterThan(0);
    });
  }
});

describe('kernel-hop-platform 无尽 / 每日', () => {
  it('无尽模式自动托管：持续向上攀爬、行数与分数增长、主题世界随高度切换', () => {
    const s = createHopState(12345);
    startHopPlatform(s, { mode: 'endless', seed: 12345, lives: 99 });
    for (let i = 0; i < 60 * 45; i += 1) stepHopPlatform(s, HOP_STEP_MS, hopAutoInput(s));
    expect(s.phase).toBe('playing');
    expect(s.maxRow).toBeGreaterThan(12);
    expect(s.platforms.length).toBeGreaterThan(18);
    expect(s.score).toBeGreaterThan(200);
    expect(s.stats.stars).toBeGreaterThan(2);
    expect([0, 1, 2]).toContain(s.world);
  });

  it('无尽模式坠落扣命并回到检查点；命尽结束 lives', () => {
    const s = createHopState(9);
    startHopPlatform(s, { mode: 'endless', seed: 9, lives: 2 });
    for (let i = 0; i < 300 && s.stats.falls === 0; i += 1) stepHopPlatform(s, HOP_STEP_MS, { left: true, right: false, jump: false });
    expect(s.stats.falls).toBe(1);
    expect(s.lives).toBe(1);
    expect(s.phase).toBe('playing');
    expect(s.player.grounded).toBe(true);
    for (let i = 0; i < 60 * 8 && s.phase === 'playing'; i += 1) stepHopPlatform(s, HOP_STEP_MS, { left: true, right: false, jump: false });
    expect(s.phase).toBe('ended');
    expect(s.endReason).toBe('lives');
  });

  it('每日挑战：同日期同种子可复现；60 秒时间到 ended/timeout；种子随日期变化', () => {
    const key = localDateKey(new Date(2026, 11, 28));
    expect(key).toBe('2026-12-28');
    expect(hopDailySeed(key)).toBe(hopDailySeed('2026-12-28'));
    expect(hopDailySeed('2026-12-28')).not.toBe(hopDailySeed('2026-12-29'));
    const a = createHopState();
    startHopPlatform(a, { mode: 'daily', dateKey: '2026-12-28' });
    expect(a.timeLimitMs).toBe(HOP_DAILY_MS);
    expect(a.levelId).toBe('daily-2026-12-28');
    let t = 0;
    while (a.phase === 'playing' && t < 70_000) {
      stepHopPlatform(a, HOP_STEP_MS, hopAutoInput(a));
      t += HOP_STEP_MS;
    }
    expect(a.phase).toBe('ended');
    expect(a.endReason === 'timeout' || a.endReason === 'lives').toBe(true);
    expect(a.maxRow).toBeGreaterThan(4);
    // 同一天同输入 → 状态/校验和一致
    const b = createHopState();
    startHopPlatform(b, { mode: 'daily', dateKey: '2026-12-28' });
    const c = createHopState();
    startHopPlatform(c, { mode: 'daily', dateKey: '2026-12-28' });
    for (let i = 0; i < 600; i += 1) {
      const inp = hopAutoInput(b);
      // 复制输入给 c，避免 c 的 autopilot 修改自身目标状态造成输入不同
      stepHopPlatform(b, HOP_STEP_MS, inp);
      stepHopPlatform(c, HOP_STEP_MS, inp);
    }
    expect(b.player.x).toBe(c.player.x);
    expect(b.player.y).toBe(c.player.y);
    expect(b.checksum).toBe(c.checksum);
    expect(b.collectedStars).toBe(c.collectedStars);
  });

  it('确定性：同 seed + 同输入序列 → 位置/校验和完全一致；不同输入则不同', () => {
    const a = createHopState(77);
    const b = createHopState(77);
    startHopPlatform(a, { mode: 'level', levelIndex: 5 });
    startHopPlatform(b, { mode: 'level', levelIndex: 5 });
    for (let i = 0; i < 400; i += 1) {
      const inp = hopAutoInput(a);
      stepHopPlatform(a, HOP_STEP_MS, inp);
      stepHopPlatform(b, HOP_STEP_MS, inp);
    }
    expect(a.checksum).toBe(b.checksum);
    expect(a.player.x).toBe(b.player.x);
    expect(a.player.y).toBe(b.player.y);
  });

  it('固定 60Hz 累加器：一帧大 dt 与多帧小 dt 结果一致', () => {
    const a = createHopState(5);
    const b = createHopState(5);
    startHopPlatform(a, { mode: 'level', levelIndex: 1 });
    startHopPlatform(b, { mode: 'level', levelIndex: 1 });
    for (let i = 0; i < 60; i += 1) stepHopPlatform(a, 1000 / 60, { left: false, right: true, jump: true });
    for (let i = 0; i < 10; i += 1) stepHopPlatform(b, 100, { left: false, right: true, jump: true });
    expect(a.tick).toBe(60);
    expect(b.tick).toBe(60);
    expect(a.checksum).toBe(b.checksum);
  });

  it('弹簧：落到 S 平台自动获得向上初速并产生 spring 事件', () => {
    const s = createHopState();
    startHopPlatform(s, { mode: 'level', levelIndex: 1 }); // garden-2 有弹簧
    runAuto(s, 150_000);
    expect(s.stats.springs).toBeGreaterThanOrEqual(1);
    expect(HOP_SPRING_V).toBeGreaterThan(12);
    expect(s.endReason).toBe('clear');
  });
});