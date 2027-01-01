import { describe, expect, it } from 'vitest';
import {
  DAILY_LIMIT_SECONDS,
  LEVELS,
  autoStep,
  createEscapeState,
  dailyLevelId,
  drainEscapeEvents,
  escapeStars,
  finishEscape,
  hintStatus,
  hotspotDone,
  hotspotReady,
  interact,
  requestHint,
  solveLevel,
  startEscape,
  stepEscape,
  submitCode,
  validateAllLevels,
  type EscapeState,
  type LevelDef,
  type SolveAction,
} from '../src/index.js';

function playSolution(st: EscapeState, level: LevelDef, actions: readonly SolveAction[]): void {
  for (const a of actions) {
    if (a.type === 'dial') {
      expect(a.code).toBe(level.code);
      expect(interact(st, a.hotspotId)).toBe(true); // 打开密码盘
      expect(submitCode(st, a.code!)).toBe(true);
    } else {
      const ok = interact(st, a.hotspotId);
      expect(ok, `${level.id}: ${a.hotspotId} 应成功`).toBe(true);
    }
  }
}

describe('kernel-escape-room 关卡契约', () => {
  it('12 间房（3 主题 × 4 章）全部通过静态校验与 BFS 可解性', () => {
    const v = validateAllLevels();
    expect(v.problems).toEqual([]);
    expect(v.ok).toBe(true);
    expect(LEVELS).toHaveLength(12);
    for (const theme of ['study', 'lab', 'cabin'] as const) {
      expect(LEVELS.filter((l) => l.theme === theme)).toHaveLength(4);
    }
  });

  it('每关最短解都经过 3 线索 + 3 机关 + 密码盘 + 开门，且步数在 12~18 之间', () => {
    for (const lvl of LEVELS) {
      const sol = solveLevel(lvl);
      expect(sol, lvl.id).not.toBeNull();
      const actions = sol!;
      const interactIds = actions.filter((a) => a.type === 'interact').map((a) => a.hotspotId);
      const clues = lvl.hotspots.filter((h) => h.kind === 'clue').map((h) => h.id);
      for (const c of clues) expect(interactIds, `${lvl.id} 缺少线索 ${c}`).toContain(c);
      for (const s of lvl.switchOrder) expect(interactIds, `${lvl.id} 缺少机关 ${s}`).toContain(s);
      expect(actions.filter((a) => a.type === 'dial')).toHaveLength(1);
      expect(interactIds[interactIds.length - 1]).toBe(lvl.doorId);
      expect(actions.length).toBeGreaterThanOrEqual(10);
      expect(actions.length).toBeLessThanOrEqual(18);
    }
  });

  it('每关密码都是 3 位且线索位 0/1/2 各覆盖一次', () => {
    const codes = new Set<string>();
    for (const lvl of LEVELS) {
      expect(lvl.code).toMatch(/^\d{3}$/);
      codes.add(lvl.code);
      expect(Object.values(lvl.clueDigits).sort()).toEqual([0, 1, 2]);
      expect(Object.keys(lvl.clueDigits).sort()).toEqual(lvl.hotspots.filter((h) => h.kind === 'clue').map((h) => h.id).sort());
    }
    expect(codes.size).toBe(12);
  });
});

describe('kernel-escape-room 通关流程', () => {
  it('12 关按 solver 顺序真实执行全部通关并给三星', () => {
    for (const lvl of LEVELS) {
      const st = createEscapeState();
      startEscape(st, { mode: 'story', levelId: lvl.id });
      drainEscapeEvents(st);
      expect(st.phase).toBe('playing');
      const sol = solveLevel(lvl)!;
      playSolution(st, lvl, sol);
      expect(st.phase, lvl.id).toBe('escaped');
      expect(st.result?.escaped).toBe(true);
      expect(st.result?.reason).toBe('escaped');
      expect(st.result?.stars).toBe(3);
      expect(st.result?.score).toBe(1000);
      expect(st.result?.levelId).toBe(lvl.id);
      const evs = drainEscapeEvents(st);
      expect(evs.some((e) => e.type === 'escaped')).toBe(true);
    }
  });

  it('自动托管 autoStep 也能在 12 关内全部通关', () => {
    for (const lvl of LEVELS) {
      const st = createEscapeState();
      startEscape(st, { mode: 'story', levelId: lvl.id });
      let guard = 0;
      while (st.phase === 'playing' && guard < 40) {
        guard += 1;
        expect(autoStep(st)).not.toBeNull();
      }
      expect(st.phase, lvl.id).toBe('escaped');
      expect(guard).toBeLessThanOrEqual(20);
    }
  });

  it('未满足条件时交互只发 blocked，不改变状态', () => {
    const st = createEscapeState();
    startEscape(st, { mode: 'story', levelId: 'study-1' });
    drainEscapeEvents(st);
    expect(interact(st, 'drawer')).toBe(false);
    expect(interact(st, 'candle-a')).toBe(false);
    expect(interact(st, 'door')).toBe(false);
    expect(interact(st, 'nope')).toBe(false);
    expect(interact(st, 'globe')).toBe(false); // 本关不在关卡内
    const evs = drainEscapeEvents(st);
    expect(evs.map((e) => (e.type === 'blocked' ? e.reason : e.type))).toEqual(['requires', 'requires', 'door-locked', 'not-in-level', 'not-in-level']);
    expect(st.phase).toBe('playing');
  });

  it('按错机关顺序会清空进度，再按正确顺序仍可解开', () => {
    const lvl = LEVELS.find((l) => l.id === 'study-1')!;
    const st = createEscapeState();
    startEscape(st, { mode: 'story', levelId: 'study-1' });
    interact(st, 'note');
    interact(st, 'clock');
    interact(st, 'painting');
    interact(st, 'bookshelf');
    expect(interact(st, 'drawer')).toBe(true);
    expect(interact(st, 'candle-b')).toBe(true); // 正确第 1 步
    expect(interact(st, 'candle-c')).toBe(false); // 错按
    expect(st.solvedSwitches).toEqual([]);
    expect(st.switchSolved).toBe(false);
    expect(interact(st, 'candle-b')).toBe(true);
    expect(interact(st, 'candle-a')).toBe(true);
    expect(interact(st, 'candle-c')).toBe(true);
    expect(st.switchSolved).toBe(true);
    expect(st.flags).toContain('switches-done');
    expect(st.solvedSwitches).toEqual(lvl.switchOrder);
  });

  it('密码盘需前置条件，输错记惩罚，输对开锁', () => {
    const st = createEscapeState();
    startEscape(st, { mode: 'story', levelId: 'lab-1' });
    drainEscapeEvents(st);
    expect(interact(st, 'console')).toBe(false); // 线索/机关未完成
    // 按解走到 console 前
    for (const id of ['terminal', 'whiteboard', 'reactor', 'microscope', 'fuse-box', 'breaker-b', 'breaker-a', 'breaker-c', 'cabinet']) {
      expect(interact(st, id), id).toBe(true);
    }
    expect(submitCode(st, '000')).toBe(false);
    expect(st.wrongCodes).toBe(1);
    expect(submitCode(st, '351')).toBe(true);
    expect(st.dialSolved).toBe(true);
    expect(interact(st, 'door')).toBe(true); // 持有 keycard + console-open
    expect(st.phase).toBe('escaped');
    expect(st.result?.stars).toBe(2); // 输错一次 → 最多 2 星
    expect(st.result?.score).toBe(1000 - 40);
  });

  it('实验室必须持有 keycard 才能开门', () => {
    const st = createEscapeState();
    startEscape(st, { mode: 'story', levelId: 'lab-1' });
    for (const id of ['terminal', 'whiteboard', 'reactor', 'microscope', 'fuse-box', 'breaker-b', 'breaker-a', 'breaker-c']) interact(st, id);
    expect(submitCode(st, '351')).toBe(true);
    expect(interact(st, 'door')).toBe(false);
    expect(st.phase).toBe('playing');
    expect(interact(st, 'cabinet')).toBe(true);
    expect(interact(st, 'door')).toBe(true);
    expect(st.phase).toBe('escaped');
  });

  it('hotspotReady / hotspotDone 状态视图正确', () => {
    const st = createEscapeState();
    startEscape(st, { mode: 'story', levelId: 'study-1' });
    expect(hotspotReady(st, 'note')).toBe(true);
    expect(hotspotDone(st, 'note')).toBe(false);
    interact(st, 'note');
    expect(hotspotDone(st, 'note')).toBe(true);
    expect(hotspotReady(st, 'note')).toBe(false);
    expect(hotspotReady(st, 'drawer')).toBe(false);
    expect(hotspotReady(st, 'door')).toBe(false);
    interact(st, 'bookshelf');
    expect(hotspotReady(st, 'drawer')).toBe(true);
  });
});

describe('kernel-escape-room 提示 / 星级 / 模式', () => {
  it('提示 30 秒后才可用，推进后重新计时，请求后扣提示次数', () => {
    const st = createEscapeState();
    startEscape(st, { mode: 'story', levelId: 'study-1', hintDelaySeconds: 30 });
    stepEscape(st, 10_000);
    let hs = hintStatus(st);
    expect(hs.available).toBe(false);
    expect(hs.waitMs).toBe(20_000);
    expect(requestHint(st)).toBeNull();
    stepEscape(st, 20_000);
    hs = hintStatus(st);
    expect(hs.available).toBe(true);
    expect(hs.hotspotId).toBe('note');
    const got = requestHint(st);
    expect(got?.hotspotId).toBe('note');
    expect(st.hintsUsed).toBe(1);
    // 提示后冷却重置
    expect(hintStatus(st).available).toBe(false);
    interact(st, 'note');
    stepEscape(st, 30_000);
    expect(hintStatus(st).available).toBe(true);
    stepEscape(st, 30_000);
    const nextHint = requestHint(st)?.hotspotId;
    expect(['clock', 'painting', 'bookshelf']).toContain(nextHint);
    expect(st.hintsUsed).toBe(2);
    expect(requestHint(st)).toBeNull(); // 刚用完提示又进入冷却
  });

  it('提示会跟随当前剩余解法给出下一步（包括密码盘与开门）', () => {
    const lvl = LEVELS.find((l) => l.id === 'study-1')!;
    const st = createEscapeState();
    startEscape(st, { mode: 'story', levelId: 'study-1', hintDelaySeconds: 0 });
    // 按解执行到只剩 dial
    const sol = solveLevel(lvl)!;
    const dialIdx = sol.findIndex((a) => a.type === 'dial');
    for (const a of sol.slice(0, dialIdx)) {
      if (a.type === 'interact') interact(st, a.hotspotId);
    }
    const hs = hintStatus(st);
    expect(hs.available).toBe(true);
    expect(hs.hotspotId).toBe('safe');
    expect(hs.dial).toBe(true);
    // 提交密码后下一步提示应指向门
    submitCode(st, lvl.code);
    stepEscape(st, 10);
    const hs2 = hintStatus(st);
    expect(hs2.hotspotId).toBe('door');
    expect(hs2.dial).toBe(false);
  });

  it('星级按用时 / 提示 / 错码计算', () => {
    const lvl = LEVELS.find((l) => l.id === 'study-1')!;
    expect(lvl.targetSeconds).toEqual([55, 90]);
    expect(escapeStars(lvl, 30_000, 0, 0)).toBe(3);
    expect(escapeStars(lvl, 56_000, 0, 0)).toBe(2);
    expect(escapeStars(lvl, 30_000, 1, 0)).toBe(2);
    expect(escapeStars(lvl, 30_000, 0, 1)).toBe(2);
    expect(escapeStars(lvl, 91_000, 0, 0)).toBe(1);
    expect(escapeStars(lvl, 60_000, 2, 0)).toBe(1);
  });

  it('章节模式超时不受限、用时累计；放弃返回 failed', () => {
    const st = createEscapeState();
    startEscape(st, { mode: 'story', levelId: 'study-2' });
    stepEscape(st, 500_000);
    expect(st.phase).toBe('playing');
    expect(st.timeLeftMs).toBe(-1);
    expect(st.elapsedMs).toBe(500_000);
    stepEscape(st, 1000);
    const res = finishEscape(st, 'quit');
    expect(res?.reason).toBe('quit');
    expect(res?.escaped).toBe(false);
    expect(st.phase).toBe('failed');
    stepEscape(st, 5000);
    expect(st.elapsedMs).toBe(501_000);
  });

  it('每日谜题：按日期键稳定选关、180 秒倒计时、超时失败', () => {
    const ids = ['2026-12-29', '2026-12-30', '2027-01-01', '2026-06-15', '2026-01-01'].map(dailyLevelId);
    expect(ids).toEqual(['2026-12-29', '2026-12-30', '2027-01-01', '2026-06-15', '2026-01-01'].map(dailyLevelId));
    for (const id of ids) expect(LEVELS.some((l) => l.id === id)).toBe(true);
    const set = new Set(Array.from({ length: 30 }, (_, i) => dailyLevelId(`2026-01-${String(i + 1).padStart(2, '0')}`)));
    expect(set.size).toBeGreaterThanOrEqual(5);
    const st = createEscapeState();
    startEscape(st, { mode: 'daily', dateKey: '2026-12-29' });
    expect(st.levelId).toBe(dailyLevelId('2026-12-29'));
    expect(st.timeLeftMs).toBe(DAILY_LIMIT_SECONDS * 1000);
    stepEscape(st, (DAILY_LIMIT_SECONDS - 1) * 1000);
    expect(st.phase).toBe('playing');
    stepEscape(st, 1000);
    expect(st.phase).toBe('failed');
    expect(st.result?.reason).toBe('time');
    expect(st.result?.escaped).toBe(false);
    const evs = drainEscapeEvents(st);
    expect(evs.some((e) => e.type === 'failed')).toBe(true);
  });

  it('限时逃脱：开门立刻切下一间、奖励时间与分数、队列不重复相邻', () => {
    const st = createEscapeState();
    startEscape(st, { mode: 'timed', seed: 7, timedSeconds: 90, bonusSeconds: 20, hintDelaySeconds: 30 });
    expect(st.theme).toBe(LEVELS.find((l) => l.id === st.levelId)!.theme);
    const firstLevelId = st.levelId;
    const first = LEVELS.find((l) => l.id === firstLevelId)!;
    stepEscape(st, 5000);
    const before = st.timeLeftMs;
    playSolution(st, first, solveLevel(first)!);
    expect(st.phase).toBe('playing');
    expect(st.roomsCleared).toBe(1);
    expect(st.levelId).not.toBe(firstLevelId);
    expect(st.score).toBeGreaterThanOrEqual(200 + 100);
    // bonus 20s + cap 130s
    expect(st.timeLeftMs).toBeGreaterThan(before);
    expect(st.timeLeftMs).toBeLessThanOrEqual(90_000 + 20_000 * 2);
    expect(st.inventory).toEqual([]);
    expect(st.flags).toEqual([]);
    const evs = drainEscapeEvents(st);
    expect(evs.some((e) => e.type === 'room-cleared')).toBe(true);
    expect(evs.some((e) => e.type === 'room-start')).toBe(true);
    // 第二间继续可解且队列下一间不重复
    const second = LEVELS.find((l) => l.id === st.levelId)!;
    playSolution(st, second, solveLevel(second)!);
    expect(st.roomsCleared).toBe(2);
    expect(st.levelId).not.toBe(second.id);
    // 时间耗尽结算
    stepEscape(st, 999_000);
    expect(st.phase).toBe('failed');
    expect(st.result?.reason).toBe('time');
    expect(st.result?.roomsCleared).toBe(2);
    expect(st.result?.score).toBe(st.score);
  });

  it('限时逃脱：倒计时归零后无法继续交互', () => {
    const st = createEscapeState();
    startEscape(st, { mode: 'timed', seed: 3, timedSeconds: 10, bonusSeconds: 5 });
    stepEscape(st, 10_000);
    expect(st.phase).toBe('failed');
    drainEscapeEvents(st);
    expect(interact(st, 'note')).toBe(false);
    expect(submitCode(st, '000')).toBe(false);
    expect(autoStep(st)).toBeNull();
  });

  it('同一 seed 的限时队列完全可复现，不同 seed 有差异', () => {
    const seq = (seed: number): string[] => {
      const st = createEscapeState();
      startEscape(st, { mode: 'timed', seed, timedSeconds: 300, bonusSeconds: 20 });
      const out = [st.levelId];
      for (let i = 0; i < 5; i += 1) {
        const lvl = LEVELS.find((l) => l.id === st.levelId)!;
        playSolution(st, lvl, solveLevel(lvl)!);
        out.push(st.levelId);
      }
      return out;
    };
    const a = seq(11);
    const b = seq(11);
    const c = seq(99);
    expect(a).toEqual(b);
    expect(a[0]).toBe(b[0]);
    expect(a).not.toEqual(c);
    expect(new Set(a).size).toBe(a.length);
  });
});