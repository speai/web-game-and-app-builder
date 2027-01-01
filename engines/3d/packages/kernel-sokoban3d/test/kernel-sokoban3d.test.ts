import { beforeEach, describe, expect, it } from 'vitest';
import {
  SOKOBAN_CHAPTERS,
  SOKOBAN_LEVELS,
  SOKOBAN_LEVEL_COUNT,
  budgetFor,
  canUndo,
  chapterOfLevel,
  clearDailyCache,
  createSokoban,
  dailyKeyFor,
  dirFromChar,
  drainSokobanEvents,
  expandPushes,
  generateDailyBoard,
  hash32,
  hintSokoban,
  isDeadlocked,
  mulberry32,
  parseRows,
  rateSolution,
  resetSokoban,
  reversePullGenerate,
  rowsFromBoard,
  solveBoard,
  solveHint,
  stateToBoard,
  tickSokoban,
  tryMove,
  undoSokoban,
  walkPath,
  buildNeighbors,
} from '../src/index.js';
import type { Dir, SokobanBoardDef, SokobanState } from '../src/index.js';

const CHAR_DIR: Record<string, Dir> = { U: 0, R: 1, D: 2, L: 3 };

function play(state: SokobanState, seq: string): void {
  for (const ch of seq) {
    const d = CHAR_DIR[ch];
    if (d === undefined) throw new Error(`bad char ${ch}`);
    tryMove(state, d);
  }
}

function tiny(rows: string[], extra: Partial<SokobanBoardDef> = {}): SokobanBoardDef {
  return {
    id: 'test',
    name: '测试',
    nameEn: 'Test',
    chapter: 0,
    rows,
    par: 1,
    optimal: '',
    pushes: 1,
    proof: { method: 'bfs-moves', states: 1, verified: true },
    ...extra,
  };
}

beforeEach(() => {
  clearDailyCache();
});

describe('parseRows / rowsFromBoard', () => {
  it('parses walls, goals, boxes, player and auto-walls the border', () => {
    const b = parseRows(['#####', '#@$##', '   .#', '#####']);
    expect(b.width).toBe(5);
    expect(b.height).toBe(4);
    expect(b.player).toBe(6);
    expect(b.boxes).toEqual([7]);
    expect(b.goals).toEqual([13]);
    expect(b.walls[0]).toBe(1);
    expect(b.walls[b.width * b.height - 1]).toBe(1);
    // 第 3 行行首空格在边界 → 自动当成墙
    expect(b.walls[10]).toBe(1);
    expect(b.walls[11]).toBe(0);
    expect(b.walls[13]).toBe(0);
  });

  it('supports * and + cells', () => {
    const b = parseRows(['#####', '#+*$#', '#####']);
    expect(b.player).toBe(6);
    expect(b.goalMask[6]).toBe(1);
    expect(b.boxes).toEqual([7, 8]);
    expect(b.goalMask[7]).toBe(1);
    expect(b.goalMask[8]).toBe(0);
    expect(b.goals).toEqual([6, 7]);
  });

  it('rejects malformed levels', () => {
    expect(() => parseRows([])).toThrow();
    expect(() => parseRows(['##', '##'])).toThrow();
    expect(() => parseRows(['#####', '#$$.#', '#####'])).toThrow(); // 两个箱子一个目标
    expect(() => parseRows(['#####', '#@@$#', '#####'])).toThrow(); // 两个玩家
    expect(() => parseRows(['#####', '#$ .#', '#####'])).toThrow(); // 没有玩家
    expect(() => parseRows(['#####', '#@X.#', '#####'])).toThrow();
    const big = Array.from({ length: 9 }, () => '#'.repeat(9));
    expect(() => parseRows(big)).toThrow();
  });

  it('round-trips through rowsFromBoard', () => {
    const rows = ['######', '#  . #', '# $  #', '# @  #', '######'];
    const b = parseRows(rows);
    expect(rowsFromBoard(b)).toEqual(rows);
  });
});

describe('state machine', () => {
  const board = tiny(['#######', '#@ $  #', '#  #  #', '#    .#', '#######'], { par: 12, optimal: 'RDRU' });

  it('walks, pushes, places and blocks with events', () => {
    const s = createSokoban(board, { mode: 'level' });
    expect(s.phase).toBe('playing');
    expect(s.player).toBe(8);
    expect(s.boxes).toEqual([10]);
    drainSokobanEvents(s);

    // 向上走一步到 (1,1)? (1,1) 是墙边… 这里 (2,1)=空格
    const up = tryMove(s, 0);
    expect(up.ok).toBe(false);
    expect(up.reason).toBe('wall');
    expect(s.moves).toBe(0);
    expect(drainSokobanEvents(s).at(-1)).toMatchObject({ type: 'blocked', reason: 'wall' });

    const right = tryMove(s, 1);
    expect(right).toMatchObject({ ok: true, pushed: false });
    expect(s.player).toBe(9);
    expect(s.moves).toBe(1);

    const push = tryMove(s, 1);
    expect(push).toMatchObject({ ok: true, pushed: true });
    expect(s.player).toBe(10);
    expect(s.boxes).toEqual([11]);
    expect(s.pushes).toBe(1);
    const evs = drainSokobanEvents(s);
    expect(evs.find((e) => e.type === 'move' && e.boxId === 0)).toMatchObject({ from: 9, to: 10, boxFrom: 10, boxTo: 11 });

    // 箱子右推是 (4,1) 空格，再右推一下
    const push2 = tryMove(s, 1);
    expect(push2.pushed).toBe(true);
    expect(s.boxes).toEqual([12]);

    // 从 (4,2) 绕到箱子下方，再向上推 → 被顶墙挡住
    const down = tryMove(s, 2);
    expect(down.ok).toBe(true);
    expect(s.player).toBe(18);
    const right2 = tryMove(s, 1);
    expect(right2.ok).toBe(true);
    expect(s.player).toBe(19);
    drainSokobanEvents(s);
    const upBlocked = tryMove(s, 0);
    expect(upBlocked).toMatchObject({ ok: false, reason: 'boxBlocked' });
    expect(s.boxes).toEqual([12]);
    void push2;
    void right2;
  });

  it('blocks a box pushed into a wall or another box', () => {
    const s = createSokoban(tiny(['#######', '#@$$..#', '#######']));
    drainSokobanEvents(s);
    const r = tryMove(s, 1);
    expect(r).toMatchObject({ ok: false, reason: 'boxBlocked' });
    expect(s.moves).toBe(0);
    expect(s.boxes).toEqual([9, 10]);
    expect(drainSokobanEvents(s).at(-1)).toMatchObject({ type: 'blocked', reason: 'boxBlocked' });

    const s2 = createSokoban(tiny(['#######', '#@$ #.#', '#######']));
    // 箱子被推到内部墙前：第二次推动被墙挡
    play(s2, 'RR');
    expect(s2.boxes).toEqual([10]);
    expect(s2.moves).toBe(1);
    const before = s2.moves;
    const res = tryMove(s2, 1);
    expect(res).toMatchObject({ ok: false, reason: 'boxBlocked' });
    expect(s2.moves).toBe(before);
    expect(s2.boxes).toEqual([10]);
  });

  it('emits place events when a box reaches / leaves a goal', () => {
    const s = createSokoban(tiny(['#######', '#@ $ .#', '#######'], { par: 3 }));
    drainSokobanEvents(s);
    play(s, 'RRR');
    expect(s.boxesOnGoal).toBe(1);
    expect(s.boxOnGoal).toEqual([true]);
    const place = drainSokobanEvents(s).filter((e) => e.type === 'place');
    expect(place).toEqual([{ type: 'place', boxId: 0, cell: 12, on: true }]);
    expect(s.phase).toBe('won');
  });

  it('undo restores walk and push steps; cannot undo after winning', () => {
    const s = createSokoban(board);
    play(s, 'RR'); // 走 1 步 + 推 1 步
    expect(s.moves).toBe(2);
    expect(s.pushes).toBe(1);
    expect(s.boxes).toEqual([11]);
    expect(canUndo(s)).toBe(true);

    expect(undoSokoban(s)).toBe(true);
    expect(s.moves).toBe(1);
    expect(s.pushes).toBe(0);
    expect(s.boxes).toEqual([10]);
    expect(s.player).toBe(9);
    expect(s.undos).toBe(1);

    expect(undoSokoban(s)).toBe(true);
    expect(s.moves).toBe(0);
    expect(s.player).toBe(8);
    expect(undoSokoban(s)).toBe(false);

    const win = createSokoban(tiny(['#######', '#@$  .#', '#######'], { par: 4 }));
    play(win, 'RRR');
    expect(win.phase).toBe('won');
    expect(undoSokoban(win)).toBe(false);
    expect(canUndo(win)).toBe(false);

    // 失败（限步用尽）后仍可撤销回 playing
    const lim = createSokoban(tiny(['#######', '#@ $ .#', '#######'], { par: 5 }), { mode: 'moves', budget: 2 });
    play(lim, 'RR');
    expect(lim.phase).toBe('failed');
    expect(undoSokoban(lim)).toBe(true);
    expect(lim.phase).toBe('playing');
    expect(lim.reason).toBeNull();
  });

  it('reset restores the initial position and counters', () => {
    const s = createSokoban(board);
    play(s, 'RR');
    tickSokoban(s, 60);
    tickSokoban(s, 60);
    expect(s.timeMs).toBe(120);
    resetSokoban(s);
    expect(s.player).toBe(8);
    expect(s.boxes).toEqual([10]);
    expect(s.moves).toBe(0);
    expect(s.pushes).toBe(0);
    expect(s.timeMs).toBe(0);
    expect(s.undoStack).toEqual([]);
    expect(s.resets).toBe(1);
    expect(s.phase).toBe('playing');
    expect(drainSokobanEvents(s).some((e) => e.type === 'reset')).toBe(true);
  });

  it('tick only advances time while playing, and tryMove is rejected after the end', () => {
    const s = createSokoban(board);
    tickSokoban(s, 16);
    tickSokoban(s, 999); // 单帧钳到 100ms
    expect(s.timeMs).toBe(116);
    const lim = createSokoban(tiny(['#######', '#@ $ .#', '#######'], { par: 5 }), { mode: 'moves', budget: 1 });
    play(lim, 'R');
    expect(lim.phase).toBe('failed');
    tickSokoban(lim, 100);
    expect(lim.timeMs).toBe(0);
    expect(tryMove(lim, 1)).toMatchObject({ ok: false, reason: 'ended' });
  });

  it('moves mode: winning on the last allowed move counts as a win, running out fails', () => {
    const def = tiny(['#######', '#@ $ .#', '#######'], { par: 3 });
    const budget = budgetFor(3, 0);
    expect(budget).toBe(6);
    const win = createSokoban(def, { mode: 'moves', budget: 3 });
    play(win, 'RRR');
    expect(win.phase).toBe('won');
    expect(win.rating).toBe(3);

    const fail = createSokoban(def, { mode: 'moves', budget: 2 });
    play(fail, 'RR');
    expect(fail.phase).toBe('failed');
    expect(fail.reason).toBe('moves');
    expect(fail.moves).toBe(2);
    expect(fail.events.some((e) => e.type === 'failed')).toBe(true);
  });

  it('wins when the optimal solution is replayed on every campaign level', () => {
    for (const def of SOKOBAN_LEVELS) {
      const s = createSokoban(def, { mode: 'level' });
      const parsed = parseRows(def.rows);
      expect(parsed.boxes.some((b) => parsed.goalMask[b] === 1)).toBe(false);
      play(s, def.optimal);
      expect(s.phase, def.id).toBe('won');
      expect(s.moves, def.id).toBe(def.par);
      expect(s.pushes, def.id).toBe(def.pushes);
      expect(s.score, def.id).toBe(1000);
      expect(s.rating, def.id).toBe(3);
      expect(s.boxesOnGoal, def.id).toBe(s.boxes.length);
      const wonEv = drainSokobanEvents(s).find((e) => e.type === 'won');
      expect(wonEv, def.id).toMatchObject({ type: 'won', moves: def.par, par: def.par, rating: 3, score: 1000 });
      expect(tryMove(s, 0)).toMatchObject({ ok: false, reason: 'ended' });
    }
  });
});

describe('rating & budget', () => {
  it('rates by par distance and scores 1000 at par', () => {
    expect(rateSolution(10, 10)).toEqual({ rating: 3, score: 1000 });
    expect(rateSolution(10, 9)).toEqual({ rating: 3, score: 1000 });
    const two = rateSolution(10, 11);
    expect(two.rating).toBe(2);
    expect(two.score).toBeLessThan(1000);
    expect(two.score).toBeGreaterThanOrEqual(300);
    expect(rateSolution(10, 13).rating).toBe(2); // slack = 3
    expect(rateSolution(10, 14).rating).toBe(1);
    expect(rateSolution(10, 30).score).toBeGreaterThanOrEqual(300);
    // 限步挑战：只要通关至少 2 星
    expect(rateSolution(10, 25, true).rating).toBe(2);
    expect(rateSolution(10, 10, true).rating).toBe(3);
  });

  it('computes move budgets with slack', () => {
    expect(budgetFor(10, 0)).toBe(13);
    expect(budgetFor(10, 3)).toBe(16);
    expect(budgetFor(10, -2)).toBe(11);
    expect(budgetFor(1, -99)).toBe(2);
    for (const def of SOKOBAN_LEVELS) {
      const b = budgetFor(def.par, 0);
      expect(b).toBeGreaterThan(def.par);
      expect(budgetFor(def.par, -2)).toBeGreaterThanOrEqual(def.par + 1);
    }
  });
});

describe('solver', () => {
  it('proves unsolvable boards without timing out', () => {
    const res = solveBoard(
      (() => {
        const p = parseRows(['######', '#$  .#', '#@   #', '######']);
        return { width: p.width, height: p.height, walls: p.walls, goalMask: p.goalMask, boxes: p.boxes, player: p.player };
      })(),
    );
    expect(res.solvable).toBe(false);
    expect(res.method).toBe('none');
    expect(res.timedOut).toBe(false);
  });

  it('matches the stored bfs-moves proof for all 24 levels', () => {
    for (const def of SOKOBAN_LEVELS) {
      const p = parseRows(def.rows);
      const res = solveBoard(
        { width: p.width, height: p.height, walls: p.walls, goalMask: p.goalMask, boxes: p.boxes, player: p.player },
        { mode: 'moves', maxStates: 1_500_000, maxMs: 5000 },
      );
      expect(res.solvable, def.id).toBe(true);
      expect(res.method, def.id).toBe('moves');
      expect(res.optimal, def.id).toBe(def.par);
      expect(res.sequence, def.id).toBe(def.optimal);
      expect(res.pushes, def.id).toBe(def.pushes);
      expect(def.proof.method).toBe('bfs-moves');
      expect(def.proof.states).toBe(res.states);
    }
  });

  it('push-mode solver returns a valid replayable sequence', () => {
    for (const def of [SOKOBAN_LEVELS[5], SOKOBAN_LEVELS[11], SOKOBAN_LEVELS[19]]) {
      if (!def) throw new Error('missing level');
      const p = parseRows(def.rows);
      const res = solveBoard(
        { width: p.width, height: p.height, walls: p.walls, goalMask: p.goalMask, boxes: p.boxes, player: p.player },
        { mode: 'push', maxStates: 400_000, maxMs: 3000 },
      );
      expect(res.solvable, def.id).toBe(true);
      expect(res.method, def.id).toBe('push');
      expect(res.sequence.length, def.id).toBe(res.optimal);
      const s = createSokoban(def);
      play(s, res.sequence);
      expect(s.phase, def.id).toBe('won');
      expect(s.pushes, def.id).toBe(res.pushes);
    }
  });

  it('expandPushes rebuilds an executable sequence and walkPath finds shortest walks', () => {
    const rows = ['#######', '#  .  #', '#  $  #', '#@    #', '#######'];
    const p = parseRows(rows);
    expect(p.boxes).toEqual([17]);
    expect(p.player).toBe(22);
    const nb = buildNeighbors(p.width, p.height, p.walls);
    const path = walkPath(nb, p.width * p.height, p.player, 24, p.boxes);
    expect(path).not.toBeNull();
    expect(path?.length).toBe(2);
    const ex = expandPushes(p.width, p.height, p.walls, [17], p.player, [{ box: 17, dir: 0 }]);
    expect(ex.valid).toBe(true);
    expect(ex.pushes).toBe(1);
    expect(ex.sequence).toBe('RRU');
    const s = createSokoban(tiny(rows));
    play(s, ex.sequence);
    expect(s.phase).toBe('won');
  });

  it('hint solves a level from any position and null on a stuck position', () => {
    const def = SOKOBAN_LEVELS[7];
    if (!def) throw new Error('missing level');
    const s = createSokoban(def);
    drainSokobanEvents(s);
    let steps = 0;
    while (s.phase === 'playing' && steps < 200) {
      const h = hintSokoban(s);
      expect(h).not.toBeNull();
      if (!h) break;
      expect(h.sequence[0]).toBe('URDL'[h.dir]);
      expect(dirFromChar(h.sequence[0] ?? '')).toBe(h.dir);
      const r = tryMove(s, h.dir);
      expect(r.ok).toBe(true);
      steps += 1;
    }
    expect(s.phase).toBe('won');
    expect(s.hintsUsed).toBe(steps);
    expect(drainSokobanEvents(s).filter((e) => e.type === 'hint').length).toBe(steps);
    expect(hintSokoban(s)).toBeNull(); // 已获胜
    expect(canUndo(s)).toBe(false);

    // 死局：把箱子推进非目标角落 → 无解提示返回 null
    const dead = createSokoban(tiny(['#######', '#@$   #', '#     #', '#    .#', '#######']));
    play(dead, 'RRR');
    expect(dead.phase).toBe('playing');
    expect(dead.boxes).toEqual([12]);
    expect(isDeadlocked(dead)).toBe(true);
    expect(hintSokoban(dead)).toBeNull();
    expect(solveHint(stateToBoard(dead))).toBeNull();
  });
});

describe('deadlock detection', () => {
  it('flags corner and goal-less wall-line deadlocks only', () => {
    const ok = createSokoban(SOKOBAN_LEVELS[0] as SokobanBoardDef);
    expect(isDeadlocked(ok)).toBe(false);
    for (const def of SOKOBAN_LEVELS) {
      const p = parseRows(def.rows);
      expect(isDeadlocked(p), def.id).toBe(false);
    }
    // 箱子贴顶墙且该行没有目标点 → 死局
    const stuckRow = parseRows(['#######', '# $   #', '#     #', '#  @ .#', '#######']);
    expect(isDeadlocked(stuckRow)).toBe(true);
    // 箱子贴右墙且该列没有目标点 → 死局
    const stuckCol = parseRows(['#######', '#     #', '#    $#', '#@  . #', '#######']);
    expect(isDeadlocked(stuckCol)).toBe(true);
    // 贴墙但该行有目标点 → 不是必然死局
    const alive = parseRows(['#######', '# $  .#', '#     #', '#  @  #', '#######']);
    expect(isDeadlocked(alive)).toBe(false);
    // 箱子已归位 → 不报死局
    const placed = parseRows(['#######', '#   * #', '#   @ #', '#######']);
    expect(isDeadlocked(placed)).toBe(false);
  });
});

describe('campaign level pack', () => {
  it('ships 24 levels, 3 chapters × 8, unique ids and sane difficulty curve', () => {
    expect(SOKOBAN_LEVEL_COUNT).toBe(24);
    expect(SOKOBAN_LEVELS.length).toBe(24);
    expect(SOKOBAN_CHAPTERS.map((c) => c.count)).toEqual([8, 8, 8]);
    const ids = new Set<string>();
    for (let i = 0; i < SOKOBAN_LEVELS.length; i += 1) {
      const def = SOKOBAN_LEVELS[i] as SokobanBoardDef;
      expect(def.levelIndex).toBe(i);
      expect(def.chapter).toBe(chapterOfLevel(i));
      expect(def.chapter).toBeLessThan(Math.floor(i / 8) + 1);
      expect(ids.has(def.id)).toBe(false);
      ids.add(def.id);
      expect(def.rows.length).toBeGreaterThanOrEqual(5);
      const p = parseRows(def.rows);
      expect(p.width * p.height).toBeLessThanOrEqual(64);
      expect(p.boxes.length).toBeLessThanOrEqual(4);
      expect(def.optimal.length).toBe(def.par);
      expect(def.par).toBeGreaterThanOrEqual(5);
      expect(def.par).toBeLessThanOrEqual(60);
      expect(def.pushes).toBeGreaterThanOrEqual(2);
      expect(def.proof.verified).toBe(true);
      expect(def.proof.method).toBe('bfs-moves');
    }
    expect(chapterOfLevel(0)).toBe(0);
    expect(chapterOfLevel(7)).toBe(0);
    expect(chapterOfLevel(8)).toBe(1);
    expect(chapterOfLevel(15)).toBe(1);
    expect(chapterOfLevel(16)).toBe(2);
    expect(chapterOfLevel(23)).toBe(2);
    const avg = (from: number): number => {
      let sum = 0;
      for (let i = from; i < from + 8; i += 1) sum += (SOKOBAN_LEVELS[i] as SokobanBoardDef).par;
      return sum / 8;
    };
    expect(avg(8)).toBeGreaterThan(avg(0));
    expect(avg(16)).toBeGreaterThan(avg(8));
  });
});

describe('daily board', () => {
  it('is deterministic per day, solvable by replay and carries a moves proof', () => {
    const key = dailyKeyFor(new Date(2026, 11, 28));
    expect(key).toBe('2026-12-28');
    const a = generateDailyBoard(key);
    const b = generateDailyBoard(key);
    expect(a).toBe(b); // 同进程缓存
    clearDailyCache();
    const c = generateDailyBoard(key);
    expect(c.rows).toEqual(a.rows);
    expect(c.par).toBe(a.par);
    expect(c.optimal).toBe(a.optimal);
    expect(a.daily).toBe(true);
    expect(a.dayKey).toBe(key);
    expect(a.levelIndex).toBe(-1);
    expect(a.name).toContain('12月28日');
    expect(a.nameEn).toContain('Dec');
    expect(a.par).toBe(a.optimal.length);
    expect(a.par).toBeGreaterThanOrEqual(6);
    const p = parseRows(a.rows);
    const fresh = solveBoard(
      { width: p.width, height: p.height, walls: p.walls, goalMask: p.goalMask, boxes: p.boxes, player: p.player },
      { mode: 'moves', maxStates: 300_000, maxMs: 3000 },
    );
    expect(fresh.solvable).toBe(true);
    expect(fresh.method).toBe('moves');
    expect(fresh.optimal).toBe(a.par);
    expect(a.proof.method).toBe('bfs-moves');
    const s = createSokoban(a, { mode: 'daily' });
    play(s, a.optimal);
    expect(s.phase).toBe('won');
    expect(s.mode).toBe('daily');
  });

  it('varies across days and covers all three themes/box counts', () => {
    const rows = new Set<string>();
    const chapters = new Set<number>();
    const boxes = new Set<number>();
    for (let i = 0; i < 12; i += 1) {
      const key = dailyKeyFor(new Date(2026, 11, 28 + i));
      const d = generateDailyBoard(key);
      rows.add(d.rows.join('/'));
      chapters.add(d.chapter);
      const p = parseRows(d.rows);
      boxes.add(p.boxes.length);
      expect(isDeadlocked(p)).toBe(false);
      expect(d.par).toBeLessThanOrEqual(64);
      expect(d.proof.verified).toBe(true);
    }
    expect(rows.size).toBeGreaterThanOrEqual(10);
    expect(chapters.size).toBe(3);
    expect(boxes.size).toBeGreaterThanOrEqual(2);
    expect(() => generateDailyBoard('not-a-date')).toThrow();
  });

  it('supports year roll-over keys', () => {
    expect(dailyKeyFor(new Date(2026, 11, 31))).toBe('2026-12-31');
    expect(dailyKeyFor(new Date(2027, 0, 1))).toBe('2027-01-01');
    const d = generateDailyBoard('2027-01-01');
    const s = createSokoban(d, { mode: 'daily' });
    play(s, d.optimal);
    expect(s.phase).toBe('won');
  });
});

describe('generator utilities', () => {
  it('mulberry32 / hash32 are deterministic', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    expect(a()).toBe(b());
    expect(a()).toBe(b());
    expect(hash32('sokoban3d')).toBe(hash32('sokoban3d'));
    expect(hash32('a')).not.toBe(hash32('b'));
  });

  it('reversePullGenerate produces boards that are solvable by construction', () => {
    const rows = reversePullGenerate({ width: 6, height: 6, walls: [], boxes: 2, pulls: 6, seed: 42 });
    expect(rows).not.toBeNull();
    if (!rows) return;
    const p = parseRows(rows);
    expect(p.boxes.length).toBe(2);
    expect(p.boxes.some((b) => p.goalMask[b] === 1)).toBe(false);
    const res = solveBoard({ width: p.width, height: p.height, walls: p.walls, goalMask: p.goalMask, boxes: p.boxes, player: p.player }, { mode: 'moves', maxStates: 200_000, maxMs: 3000 });
    expect(res.solvable).toBe(true);
    // 相同种子结果一致
    expect(reversePullGenerate({ width: 6, height: 6, walls: [], boxes: 2, pulls: 6, seed: 42 })).toEqual(rows);
    // 过小的棋盘直接拒绝
    expect(reversePullGenerate({ width: 4, height: 4, walls: [], boxes: 3, pulls: 2, seed: 1 })).toBeNull();
  });

  it('clock injection is opt-in: no clock ignores maxMs (state budget only), injected clock can force timeout', () => {
    const p = parseRows(['#######', '#@$ . #', '#######']);
    const board = { width: p.width, height: p.height, walls: p.walls, goalMask: p.goalMask, boxes: p.boxes, player: p.player };
    // 不传 now：maxMs=1 被忽略，只按 maxStates 预算，解出最优解
    const noClock = solveBoard(board, { mode: 'moves', maxStates: 50_000, maxMs: 1 });
    expect(noClock.solvable).toBe(true);
    expect(noClock.timedOut).toBe(false);
    expect(noClock.sequence).toBe('RR');
    // 注入每调用一次前进 5ms 的时钟：maxMs=1 在首个检查点就截止
    let t = 0;
    const starved = solveBoard(board, { mode: 'moves', maxStates: 50_000, maxMs: 1, now: () => (t += 5) });
    expect(starved.timedOut).toBe(true);
    expect(starved.solvable).toBe(false);
    // 注入充足预算的时钟：正常解出
    let u = 0;
    const fast = solveBoard(board, { mode: 'moves', maxStates: 50_000, maxMs: 1000, now: () => (u += 1) });
    expect(fast.solvable).toBe(true);
    expect(fast.timedOut).toBe(false);
  });
});
