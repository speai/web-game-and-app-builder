import { describe, expect, it } from 'vitest';
import {
  CUBE_MOVES,
  CUBE_SCRAMBLE_DEPTH,
  applyCubeMove,
  createCubeState,
  cubieStickers,
  dailyKeyFor,
  faceStats,
  forceFailCubeTurn,
  hintCubeTurn,
  invertMove,
  isSolved,
  scrambleMoves,
  seedForDayKey,
  solutionFrom,
  solvedFaceCount,
  startCubeTurn,
  stepCubeTurn,
  type CubeMove,
  type CubeTurnState,
} from '../src/index.js';

function startAndScramble(state: CubeTurnState, opts: Parameters<typeof startCubeTurn>[1]): void {
  startCubeTurn(state, opts);
  for (const m of state.scramble) {
    const res = applyCubeMove(state, m, 'scramble');
    expect(res.ok).toBe(true);
  }
}

describe('kernel-cube-turn · 方块与层转', () => {
  it('26 个方块、54 张贴纸（角 24 + 棱 24 + 心 6），初始六面全复原', () => {
    const st = createCubeState();
    expect(st.cubies.length).toBe(26);
    const stickers = st.cubies.reduce((n, c) => n + cubieStickers(c).length, 0);
    expect(stickers).toBe(54);
    expect(isSolved(st)).toBe(true);
    expect(solvedFaceCount(st)).toBe(6);
    const stats = faceStats(st);
    expect(stats.length).toBe(6);
    for (let f = 0; f < 6; f += 1) {
      expect(stats[f]!.reduce((a, b) => a + b, 0)).toBe(9);
      expect(stats[f]![f]).toBe(9);
    }
  });

  it('12 种层转各自做 4 次回到复原态；走一步再走逆步回到复原态', () => {
    for (const m of CUBE_MOVES) {
      const st = createCubeState();
      startCubeTurn(st, { mode: 'timed', seed: 1, scrambleDepth: 4 });
      st.scramble = [m];
      st.scrambleLeft = 1;
      applyCubeMove(st, m, 'scramble');
      expect(st.phase).toBe('playing');
      expect(isSolved(st)).toBe(false);
      applyCubeMove(st, m, 'user');
      expect(isSolved(st)).toBe(false);
      applyCubeMove(st, m, 'user');
      expect(isSolved(st)).toBe(false);
      const last = applyCubeMove(st, m, 'user');
      expect(last.solved).toBe(true);
      expect(isSolved(st)).toBe(true);
    }
    for (const m of CUBE_MOVES) {
      const st = createCubeState();
      startCubeTurn(st, { mode: 'timed', seed: 2, scrambleDepth: 4 });
      st.scramble = [m, 'U', 'D'];
      st.scrambleLeft = 3;
      applyCubeMove(st, m, 'scramble');
      applyCubeMove(st, 'U', 'scramble');
      applyCubeMove(st, 'D', 'scramble');
      expect(isSolved(st)).toBe(false);
      applyCubeMove(st, invertMove('D'), 'user');
      applyCubeMove(st, invertMove('U'), 'user');
      applyCubeMove(st, invertMove(m), 'user');
      expect(isSolved(st)).toBe(true);
    }
  });

  it('(R U R\' U\') × 6 = 复原（魔方群六次重复恒等式）', () => {
    const st = createCubeState();
    startCubeTurn(st, { mode: 'timed', seed: 3, scrambleDepth: 6 });
    st.scramble = ['R', 'U', "R'", "U'"];
    st.scrambleLeft = 4;
    for (const m of st.scramble) applyCubeMove(st, m, 'scramble');
    expect(isSolved(st)).toBe(false);
    // 打乱阶段已走过 1 轮，再走 5 轮共 6 轮回到复原态（前 4 轮不应复原）
    for (let rep = 1; rep <= 5; rep += 1) {
      const seq: CubeMove[] = ['R', 'U', "R'", "U'"];
      for (const m of seq) applyCubeMove(st, m, 'user');
      expect(isSolved(st)).toBe(rep === 5);
    }
  });

  it('打乱序列确定性、不同种子不同、无连续同面', () => {
    const a = scrambleMoves(12345, 14);
    const b = scrambleMoves(12345, 14);
    const c = scrambleMoves(54321, 14);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(a.length).toBe(14);
    for (let i = 1; i < a.length; i += 1) expect(a[i]![0]).not.toBe(a[i - 1]![0]);
    for (const m of a) expect(CUBE_MOVES).toContain(m);
  });
});

describe('kernel-cube-turn · 三模式状态机', () => {
  it('打乱阶段不计步，打乱完成进入 playing 并开始计时', () => {
    const st = createCubeState();
    startCubeTurn(st, { mode: 'timed', seed: 11, timedSeconds: 60 });
    expect(st.phase).toBe('scrambling');
    expect(st.scrambleLeft).toBe(CUBE_SCRAMBLE_DEPTH.timed);
    expect(st.timeLeftMs).toBe(60000);
    stepCubeTurn(st, 500);
    expect(st.elapsedMs).toBe(0);
    expect(applyCubeMove(st, 'U', 'user').ok).toBe(false);
    for (const m of st.scramble) applyCubeMove(st, m, 'scramble');
    expect(st.phase).toBe('playing');
    expect(st.moves).toBe(0);
    expect(isSolved(st)).toBe(false);
    stepCubeTurn(st, 1500);
    expect(st.elapsedMs).toBe(1500);
    expect(st.timeLeftMs).toBe(58500);
  });

  it('限时复原：逆序撤销打乱即复原，三星且得分 > 1000', () => {
    const st = createCubeState();
    startAndScramble(st, { mode: 'timed', seed: 2026, timedSeconds: 90 });
    const plan = solutionFrom(st);
    expect(plan.length).toBe(st.scrambleDepth);
    let res = { solved: false, ok: false };
    for (const m of plan) res = applyCubeMove(st, m, 'user');
    expect(res.solved).toBe(true);
    expect(st.phase).toBe('solved');
    expect(st.rating).toBe(3);
    expect(st.score).toBeGreaterThan(1000);
    // 已结束后再走无效
    expect(applyCubeMove(st, 'U', 'user').ok).toBe(false);
  });

  it('限时复原：时间耗尽判负 timeout；forceFail 同样生效', () => {
    const st = createCubeState();
    startAndScramble(st, { mode: 'timed', seed: 5, timedSeconds: 10 });
    stepCubeTurn(st, 4000);
    expect(st.phase).toBe('playing');
    stepCubeTurn(st, 7000);
    expect(st.phase).toBe('failed');
    expect(st.failReason).toBe('timeout');
    expect(st.timeLeftMs).toBe(0);
    const st2 = createCubeState();
    startAndScramble(st2, { mode: 'daily', seed: 5 });
    forceFailCubeTurn(st2, 'timeout');
    expect(st2.phase).toBe('failed');
    expect(st2.timeLeftMs).toBe(0);
  });

  it('步数挑战：预算递减，逆序解 12 步 3 星，超出预算判负 moves', () => {
    const st = createCubeState();
    startAndScramble(st, { mode: 'moves', seed: 77, moveLimit: 28 });
    expect(st.phase).toBe('playing');
    expect(st.movesLeft).toBe(28);
    expect(st.timeLimitMs).toBe(0);
    for (const m of solutionFrom(st)) applyCubeMove(st, m, 'user');
    expect(st.phase).toBe('solved');
    expect(st.moves).toBe(12);
    expect(st.rating).toBe(3);
    expect(st.score).toBeGreaterThan(1200);

    const st2 = createCubeState();
    startAndScramble(st2, { mode: 'moves', seed: 77, moveLimit: 10 });
    // 打乱 12 步 > 预算 10：随便走 10 步必然耗尽预算（或提前复原）
    let guard = 0;
    while (st2.phase === 'playing' && guard < 20) {
      applyCubeMove(st2, 'R', 'user');
      guard += 1;
    }
    expect(st2.phase).toBe('failed');
    expect(st2.failReason).toBe('moves');
    expect(st2.movesLeft).toBe(0);
    expect(st2.moves).toBe(10);
  });

  it('每日打乱：同一 dayKey 同一打乱与种子，不同日期不同；时限 120 秒', () => {
    const a = createCubeState();
    const b = createCubeState();
    const c = createCubeState();
    startCubeTurn(a, { mode: 'daily', dayKey: '20261228' });
    startCubeTurn(b, { mode: 'daily', dayKey: '20261228' });
    startCubeTurn(c, { mode: 'daily', dayKey: '20261229' });
    expect(a.scramble).toEqual(b.scramble);
    expect(a.seed).toBe(b.seed);
    expect(a.seed).toBe(seedForDayKey('20261228'));
    expect(a.scramble).not.toEqual(c.scramble);
    expect(a.scrambleDepth).toBe(CUBE_SCRAMBLE_DEPTH.daily);
    expect(a.timeLimitMs).toBe(120000);
    expect(dailyKeyFor(new Date(2026, 11, 28))).toBe('20261228');
  });

  it('每日打乱：按提示逐步走一定复原，星级随剩余时间分档', () => {
    const st = createCubeState();
    startAndScramble(st, { mode: 'daily', dayKey: '20261228' });
    // 先乱走两步，再用提示走完
    applyCubeMove(st, 'R', 'user');
    applyCubeMove(st, 'U', 'user');
    stepCubeTurn(st, 30000);
    let guard = 0;
    while (st.phase === 'playing' && guard < 60) {
      const h = hintCubeTurn(st);
      expect(h).not.toBeNull();
      applyCubeMove(st, h as CubeMove, 'user');
      guard += 1;
    }
    expect(st.phase).toBe('solved');
    expect(guard).toBeLessThanOrEqual(2 + st.scrambleDepth);
    // 剩 90s / 120s = 75% → 3 星
    expect(st.rating).toBe(3);
    expect(hintCubeTurn(st)).toBeNull();
  });

  it('提示：未走步时的提示序列逐条执行可复原；走错步后提示先撤销再解打乱', () => {
    const st = createCubeState();
    startAndScramble(st, { mode: 'moves', seed: 909, moveLimit: 40 });
    applyCubeMove(st, 'F', 'user');
    applyCubeMove(st, 'L', 'user');
    const plan = solutionFrom(st);
    expect(plan.length).toBe(2 + st.scrambleDepth);
    expect(plan[0]).toBe(invertMove('L'));
    expect(plan[1]).toBe(invertMove('F'));
  });
});