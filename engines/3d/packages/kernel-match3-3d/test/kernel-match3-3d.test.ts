import { describe, expect, it } from 'vitest';
import {
  MATCH3_CELLS,
  MATCH3_LEVELS,
  MATCH3_LEVEL_COUNT,
  MATCH3_SIZE,
  MATCH3_TIMED_MS,
  autoSwapMatch3,
  boardIndex,
  createMatch3State,
  drainMatch3Events,
  ensurePlayable,
  findHint,
  findRuns,
  forceFinishMatch3,
  hasPossibleMove,
  hintMatch3,
  match3Level,
  snapshotChecksum,
  startMatch3,
  stepMatch3,
  swapMatch3,
  type Cell,
  type GemType,
  type Match3State,
} from '../src/index';

function sequenceBoard(state: Match3State, rows: number[][]): void {
  // 测试用：直接铺盘（确保无三连），并把特殊块清空
  state.board = new Array<Cell | null>(MATCH3_CELLS).fill(null);
  let id = 1000;
  for (let r = 0; r < MATCH3_SIZE; r += 1) {
    for (let c = 0; c < MATCH3_SIZE; c += 1) {
      const t = (((rows[r]?.[c] ?? 0) % 6) + 6) % 6;
      state.board[boardIndex(r, c)] = { id: id++, type: t as GemType, special: 'none' };
    }
  }
}

describe('kernel-match3-3d · 基础与棋盘生成', () => {
  it('24 关分 3 章，步数与目标分递增', () => {
    expect(MATCH3_LEVELS).toHaveLength(MATCH3_LEVEL_COUNT);
    expect(match3Level(0).chapter).toBe(0);
    expect(match3Level(8).chapter).toBe(1);
    expect(match3Level(23).chapter).toBe(2);
    for (let i = 1; i < MATCH3_LEVEL_COUNT; i += 1) expect(match3Level(i).target).toBeGreaterThan(match3Level(i - 1).target);
    expect(match3Level(99).index).toBe(23);
    expect(match3Level(-3).index).toBe(0);
  });

  it('开局棋盘 49 格填满、无初始三连且必有可行步', () => {
    for (const seed of [1, 7, 42, 999, 123456]) {
      const st = startMatch3(createMatch3State(seed), { mode: 'level', levelIndex: 0 });
      expect(st.board).toHaveLength(MATCH3_CELLS);
      expect(st.board.every((c) => c !== null && c.special === 'none')).toBe(true);
      expect(findRuns(st.board)).toHaveLength(0);
      expect(hasPossibleMove(st.board)).toBe(true);
      expect(drainMatch3Events(st).some((e) => e.type === 'start')).toBe(true);
    }
  });

  it('同一种子同模式恒等（每日/重放口径）', () => {
    const a = startMatch3(createMatch3State(5), { mode: 'level', levelIndex: 2 });
    const b = startMatch3(createMatch3State(5), { mode: 'level', levelIndex: 2 });
    expect(snapshotChecksum(a)).toBe(snapshotChecksum(b));
    const seqA: string[] = [];
    const seqB: string[] = [];
    for (let i = 0; i < 8; i += 1) {
      const ra = autoSwapMatch3(a);
      const rb = autoSwapMatch3(b);
      seqA.push(`${ra.ok}|${ra.cleared}|${ra.gain}|${a.score}`);
      seqB.push(`${rb.ok}|${rb.cleared}|${rb.gain}|${b.score}`);
    }
    expect(seqA).toEqual(seqB);
    expect(snapshotChecksum(a)).toBe(snapshotChecksum(b));
  });

  it('非相邻 / 越界 / 非游玩态交换被拒绝', () => {
    const st = createMatch3State(1);
    expect(swapMatch3(st, 0, 0, 0, 1)).toEqual({ ok: false });
    startMatch3(st, { mode: 'level', levelIndex: 0 });
    expect(swapMatch3(st, 0, 0, 0, 2)).toEqual({ ok: false });
    expect(swapMatch3(st, 0, 0, 1, 1)).toEqual({ ok: false });
    expect(swapMatch3(st, -1, 0, 0, 0)).toEqual({ ok: false });
    expect(swapMatch3(st, 0, 0, 0, 99)).toEqual({ ok: false });
    forceFinishMatch3(st, 'moves');
    expect(swapMatch3(st, 0, 0, 0, 1)).toEqual({ ok: false });
  });

  it('无效交换换回原盘且不扣步数', () => {
    const st = startMatch3(createMatch3State(9), { mode: 'level', levelIndex: 0 });
    // 构造一个没有相邻可消的棋盘扫描：找任意非 hint 的相邻对
    sequenceBoard(st, [
      [0, 1, 0, 1, 0, 1, 0],
      [1, 0, 1, 0, 1, 0, 1],
      [0, 1, 0, 1, 0, 1, 0],
      [1, 0, 1, 0, 1, 0, 1],
      [0, 1, 0, 1, 0, 1, 0],
      [1, 0, 1, 0, 1, 0, 1],
      [0, 1, 0, 1, 0, 1, 0],
    ]);
    const before = snapshotChecksum(st);
    const moves = st.movesLeft;
    // 棋盘方格交错没有任何三连，任何交换都不成立（0/1 交换也最多 2 连）
    const res = swapMatch3(st, 0, 0, 0, 1);
    expect(res.ok).toBe(false);
    expect(res.invalid).toBe(true);
    expect(st.movesLeft).toBe(moves);
    expect(snapshotChecksum(st)).toBe(before);
    expect(st.stats.invalid).toBe(1);
  });
});

describe('kernel-match3-3d · 消除、计分与特殊块', () => {
  it('三连消除得分、消耗步数并落入新宝石', () => {
    const st = startMatch3(createMatch3State(3), { mode: 'level', levelIndex: 2 });
    st.movesLeft = 20;
    st.target = 99999;
    st.score = 0;
    sequenceBoard(st, [
      [0, 0, 1, 0, 1, 2, 3],
      [1, 2, 0, 2, 2, 3, 4],
      [2, 3, 1, 3, 3, 4, 5],
      [3, 4, 2, 4, 5, 0, 1],
      [4, 5, 3, 5, 0, 1, 2],
      [5, 0, 4, 1, 2, 3, 4],
      [0, 1, 5, 2, 3, 4, 5],
    ]);
    const beforeIds = st.board.map((c) => c?.id);
    // 交换 (0,2)=1 与 (1,2)=0 → 第 0 行 0,0,0 三连 + 第 1 行可能无
    const res = swapMatch3(st, 0, 2, 1, 2);
    expect(res.ok).toBe(true);
    expect(res.cleared).toBeGreaterThanOrEqual(3);
    expect(res.gain).toBeGreaterThanOrEqual(180);
    expect(st.movesLeft).toBe(19);
    expect(st.score).toBe(res.gain);
    expect(st.board.every((c) => c !== null)).toBe(true);
    expect(findRuns(st.board)).toHaveLength(0);
    // 至少新补了 3 个原盘中不存在的 id
    const afterIds = new Set(st.board.map((c) => c!.id));
    const fresh = [...afterIds].filter((id) => !beforeIds.includes(id));
    expect(fresh.length).toBeGreaterThanOrEqual(3);
    const evs = drainMatch3Events(st);
    expect(evs.some((e) => e.type === 'swap')).toBe(true);
    expect(evs.some((e) => e.type === 'clear')).toBe(true);
    expect(evs.some((e) => e.type === 'fall')).toBe(true);
    expect(evs.some((e) => e.type === 'turnEnd')).toBe(true);
  });

  it('四连横向生成行火箭', () => {
    const st = startMatch3(createMatch3State(4), { mode: 'level', levelIndex: 2 });
    st.movesLeft = 20;
    st.target = 99999;
    sequenceBoard(st, [
      [0, 0, 1, 0, 1, 2, 3],
      [2, 3, 0, 2, 3, 4, 5],
      [3, 4, 2, 3, 4, 5, 0],
      [4, 5, 3, 4, 5, 0, 1],
      [5, 1, 4, 5, 0, 1, 2],
      [1, 2, 5, 0, 1, 2, 3],
      [2, 3, 0, 1, 2, 3, 4],
    ]);
    // 交换 (1,2)=0 与 (0,2)=1 → 第 0 行 0,0,0,0 四连
    const res = swapMatch3(st, 0, 2, 1, 2);
    expect(res.ok).toBe(true);
    const specials = st.board.filter((c) => c && c.special !== 'none');
    expect(specials.length).toBeGreaterThanOrEqual(1);
    expect(specials.some((c) => c!.special === 'row' && c!.type === 0)).toBe(true);
    expect(st.stats.specialsCreated).toBeGreaterThanOrEqual(1);
  });

  it('五连生成彩虹，彩虹与普通宝石交换清除该色并大量得分', () => {
    const st = startMatch3(createMatch3State(4), { mode: 'level', levelIndex: 2 });
    st.movesLeft = 20;
    st.target = 99999;
    sequenceBoard(st, [
      [0, 0, 1, 0, 0, 2, 3],
      [2, 3, 0, 2, 3, 4, 5],
      [3, 4, 2, 3, 4, 5, 1],
      [4, 5, 3, 4, 5, 0, 2],
      [5, 1, 4, 5, 0, 1, 3],
      [1, 2, 5, 0, 1, 2, 4],
      [2, 3, 0, 1, 2, 3, 5],
    ]);
    const res = swapMatch3(st, 0, 2, 1, 2);
    expect(res.ok).toBe(true);
    const rainbow = st.board.find((c) => c?.special === 'rainbow');
    expect(rainbow).toBeTruthy();
    expect(rainbow!.type).toBe(0);
    // 找到彩虹并和相邻普通块交换
    const ri = st.board.indexOf(rainbow!);
    const rr = Math.floor(ri / MATCH3_SIZE);
    const rc = ri % MATCH3_SIZE;
    const partner = rc < MATCH3_SIZE - 1 ? { r: rr, c: rc + 1 } : { r: rr, c: rc - 1 };
    const partnerType = st.board[boardIndex(partner.r, partner.c)]!.type;
    const countBefore = st.board.filter((c) => c?.type === partnerType).length;
    st.movesLeft = 20;
    st.target = 99999;
    const before = st.score;
    const res2 = swapMatch3(st, rr, rc, partner.r, partner.c);
    expect(res2.ok).toBe(true);
    expect(res2.cleared).toBeGreaterThanOrEqual(countBefore);
    expect(st.score).toBeGreaterThan(before + 500);
  });

  it('炸弹清 3×3 区域', () => {
    const st = startMatch3(createMatch3State(4), { mode: 'level', levelIndex: 2 });
    st.movesLeft = 20;
    st.target = 99999;
    sequenceBoard(st, [
      [0, 1, 0, 2, 3, 4, 5],
      [1, 0, 1, 2, 3, 4, 5],
      [2, 3, 2, 0, 1, 4, 5],
      [3, 4, 3, 1, 2, 0, 5],
      [4, 5, 4, 2, 3, 1, 0],
      [5, 0, 5, 3, 4, 2, 1],
      [0, 1, 2, 4, 5, 3, 2],
    ]);
    // 在 (2,2) 放炸弹，与右侧 (2,3)=0 交换 → 无普通三连，但特殊块被激活，应清 3×3 至少 9 格
    st.board[boardIndex(2, 2)] = { id: 9001, type: 5, special: 'bomb' };
    const res = swapMatch3(st, 2, 2, 2, 3);
    expect(res.ok).toBe(true);
    expect(res.cleared).toBeGreaterThanOrEqual(9);
    expect(drainMatch3Events(st).some((e) => e.type === 'special' && e.kind === 'bomb')).toBe(true);
  });

  it('无限连锁不会死循环（每步落子后均无遗留三连）', () => {
    const st = startMatch3(createMatch3State(77), { mode: 'level', levelIndex: 3 });
    st.movesLeft = 99;
    st.target = 999999;
    for (let i = 0; i < 40; i += 1) {
      if (st.phase !== 'playing') break;
      const r = autoSwapMatch3(st);
      expect(r.ok).toBe(true);
      expect(findRuns(st.board)).toHaveLength(0);
      expect(st.board.every((c) => c !== null)).toBe(true);
    }
  });
});

describe('kernel-match3-3d · 模式与结束', () => {
  it('关卡达到目标分即通关，剩余步数决定 1–3 星', () => {
    const st = startMatch3(createMatch3State(2), { mode: 'level', levelIndex: 0 });
    st.movesLeft = 15;
    st.score = match3Level(0).target - 1;
    st.target = match3Level(0).target;
    // 构造一步必得分的盘
    sequenceBoard(st, [
      [0, 0, 1, 0, 1, 2, 3],
      [1, 2, 0, 2, 3, 4, 5],
      [2, 3, 1, 3, 4, 5, 0],
      [3, 4, 2, 4, 5, 0, 1],
      [4, 5, 3, 5, 0, 1, 2],
      [5, 0, 4, 1, 2, 3, 4],
      [0, 1, 5, 2, 3, 4, 5],
    ]);
    const res = swapMatch3(st, 0, 2, 1, 2);
    expect(res.ok).toBe(true);
    expect(st.phase).toBe('ended');
    expect(st.endReason).toBe('clear');
    const ratio = st.movesLeft / st.movesTotal;
    expect(st.rating).toBe(ratio >= 0.4 ? 3 : ratio >= 0.15 ? 2 : 1);
    expect(drainMatch3Events(st).some((e) => e.type === 'finish' && e.reason === 'clear')).toBe(true);
  });

  it('关卡步数用尽未达标则失败（rating 0）', () => {
    const st = startMatch3(createMatch3State(2), { mode: 'level', levelIndex: 0 });
    st.movesLeft = 1;
    st.movesTotal = 20;
    st.target = 999999;
    sequenceBoard(st, [
      [0, 0, 1, 0, 1, 2, 3],
      [1, 2, 0, 2, 3, 4, 5],
      [2, 3, 1, 3, 4, 5, 0],
      [3, 4, 2, 4, 5, 0, 1],
      [4, 5, 3, 5, 0, 1, 2],
      [5, 0, 4, 1, 2, 3, 4],
      [0, 1, 5, 2, 3, 4, 5],
    ]);
    const res = swapMatch3(st, 0, 2, 1, 2);
    expect(res.ok).toBe(true);
    expect(st.phase).toBe('ended');
    expect(st.endReason).toBe('moves');
    expect(st.rating).toBe(0);
  });

  it('限时模式：不扣步数，倒计时归零结束并按分数评级', () => {
    const st = startMatch3(createMatch3State(11), { mode: 'timed', seed: 11 });
    expect(st.movesLeft).toBe(-1);
    expect(st.timeLeftMs).toBe(MATCH3_TIMED_MS);
    st.timeLeftMs = 400;
    expect(stepMatch3(st, 150)).toBe(false);
    expect(st.timeLeftMs).toBe(250);
    expect(stepMatch3(st, 999)).toBe(true); // dt 被钳到 250，恰好耗尽
    expect(st.timeLeftMs).toBe(0);
    expect(st.phase).toBe('ended');
    expect(st.endReason).toBe('timeout');
    expect(st.rating).toBe(0);
    expect(stepMatch3(st, 100)).toBe(false);
    // 限时中换一步不扣 movesLeft
    const st2 = startMatch3(createMatch3State(11), { mode: 'timed', seed: 11 });
    const hint = hintMatch3(st2)!;
    expect(hint).toBeTruthy();
    const r = swapMatch3(st2, hint.a.row, hint.a.col, hint.b.row, hint.b.col);
    expect(r.ok).toBe(true);
    expect(st2.movesLeft).toBe(-1);
    expect(st2.timeLeftMs).toBe(MATCH3_TIMED_MS);
  });

  it('限时评级阈值 1/2/3 星', () => {
    for (const [score, rating] of [[0, 0], [100, 1], [3000, 2], [6000, 3], [99999, 3]] as const) {
      const st = startMatch3(createMatch3State(1), { mode: 'timed', seed: 1 });
      st.score = score;
      forceFinishMatch3(st, 'timeout');
      expect(st.rating).toBe(rating);
    }
  });

  it('无尽模式：达到目标升阶奖励 8 步，步数用尽结束', () => {
    const st = startMatch3(createMatch3State(21), { mode: 'endless', seed: 21 });
    expect(st.movesLeft).toBe(25);
    expect(st.stage).toBe(1);
    st.score = 0;
    // 用提示走一步，并强制加分以触发升阶
    st.score = 1750;
    const hint = findHint(st.board)!;
    // 先构造一个稳定三连盘避免不可控
    sequenceBoard(st, [
      [0, 0, 1, 0, 1, 2, 3],
      [1, 2, 0, 2, 3, 4, 5],
      [2, 3, 1, 3, 4, 5, 0],
      [3, 4, 2, 4, 5, 0, 1],
      [4, 5, 3, 5, 0, 1, 2],
      [5, 0, 4, 1, 2, 3, 4],
      [0, 1, 5, 2, 3, 4, 5],
    ]);
    const movesBefore = st.movesLeft;
    const res = swapMatch3(st, 0, 2, 1, 2);
    expect(res.ok).toBe(true);
    expect(st.stage).toBeGreaterThanOrEqual(2);
    expect(st.movesLeft).toBeGreaterThanOrEqual(movesBefore - 1);
    expect(st.movesBonus).toBeGreaterThanOrEqual(8);
    expect(drainMatch3Events(st).some((e) => e.type === 'endlessUp')).toBe(true);
    // 强制耗尽
    st.movesLeft = 1;
    st.score = 100; // 不会升阶
    // 制造下一步不会结束的盘并执行 → 步数 0 结束
    const st2 = startMatch3(createMatch3State(21), { mode: 'endless', seed: 21 });
    st2.movesLeft = 1;
    sequenceBoard(st2, [
      [0, 0, 1, 0, 1, 2, 3],
      [1, 2, 0, 2, 3, 4, 5],
      [2, 3, 1, 3, 4, 5, 0],
      [3, 4, 2, 4, 5, 0, 1],
      [4, 5, 3, 5, 0, 1, 2],
      [5, 0, 4, 1, 2, 3, 4],
      [0, 1, 5, 2, 3, 4, 5],
    ]);
    st2.score = 0;
    st2.endlessTarget = 99999;
    swapMatch3(st2, 0, 2, 1, 2);
    expect(st2.phase).toBe('ended');
    expect(st2.endReason).toBe('moves');
    void hint;
  });

  it('死局棋盘会被 Detection 并自动重排为可玩盘面', () => {
    const st = startMatch3(createMatch3State(31), { mode: 'level', levelIndex: 4 });
    st.movesLeft = 30;
    st.target = 999999;
    // 用固定 LCG 搜一个真正无可行交换的 7×7 盘（6 色）
    let dead: Cell[] | null = null;
    let rng = 0x1234567;
    for (let t = 0; t < 300000 && !dead; t += 1) {
      const b: Cell[] = [];
      for (let i = 0; i < MATCH3_CELLS; i += 1) {
        rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
        b.push({ id: 5000 + i, type: ((rng >>> 16) % 6) as GemType, special: 'none' });
      }
      if (!hasPossibleMove(b)) dead = b;
    }
    expect(dead).toBeTruthy();
    st.board = dead!;
    expect(hasPossibleMove(st.board)).toBe(false);
    drainMatch3Events(st);
    expect(ensurePlayable(st)).toBe(true);
    expect(hasPossibleMove(st.board)).toBe(true);
    expect(findRuns(st.board)).toHaveLength(0);
    expect(st.board.every((c) => c !== null)).toBe(true);
    expect(st.stats.shuffled).toBeGreaterThanOrEqual(1);
    expect(drainMatch3Events(st).some((e) => e.type === 'shuffle')).toBe(true);
    // 已有可行步时不再重排
    expect(ensurePlayable(st)).toBe(false);
  });
})
