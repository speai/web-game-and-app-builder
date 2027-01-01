import { describe, expect, it } from 'vitest';
import {
  KIDS_PUZZLE_THEMES,
  KIDS_PUZZLE_THEME_IDS,
  boardRemainingTray,
  buildKidsPuzzleBoards,
  createStateKidsPuzzle,
  currentBoardComplete,
  currentBoardPlaced,
  currentKidsPuzzleBoard,
  dispatchKidsPuzzle,
  kidsPuzzleSignature,
  kidsPuzzleStars,
  normalizeConfigKidsPuzzle,
  type StateKidsPuzzle,
} from '../src/index';

function firstUnplacedSlot(state: StateKidsPuzzle): number {
  const board = currentKidsPuzzleBoard(state)!;
  return board.slots.findIndex((id) => !board.placed.includes(id));
}

function solveCurrentPair(state: StateKidsPuzzle): StateKidsPuzzle {
  const board = currentKidsPuzzleBoard(state)!;
  const slotIndex = firstUnplacedSlot(state);
  const id = board.slots[slotIndex]!;
  let next = dispatchKidsPuzzle(state, { type: 'select', id });
  next = dispatchKidsPuzzle(next, { type: 'place', slotIndex });
  return next;
}

function solveBoard(state: StateKidsPuzzle): StateKidsPuzzle {
  let s = state;
  while (!currentBoardComplete(s)) s = solveCurrentPair(s);
  return s;
}

describe('kernel-kids-puzzle 儿童形状配对内核', () => {
  it('normalizes theme and pairs with shapes/4 fallback', () => {
    expect(normalizeConfigKidsPuzzle(undefined)).toEqual({ theme: 'shapes', pairs: 4 });
    expect(normalizeConfigKidsPuzzle({ theme: 'sweets', pairs: '6' })).toEqual({ theme: 'sweets', pairs: 6 });
    expect(normalizeConfigKidsPuzzle({ theme: 'sweets', pairs: 6 })).toEqual({ theme: 'sweets', pairs: 6 });
    expect(normalizeConfigKidsPuzzle({ theme: 'x', pairs: 5 })).toEqual({ theme: 'shapes', pairs: 4 });
  });

  it('ships 3 original themes x 8 unique shapes with icons', () => {
    expect(KIDS_PUZZLE_THEME_IDS).toEqual(['shapes', 'garden', 'sweets']);
    for (const id of KIDS_PUZZLE_THEME_IDS) {
      const theme = KIDS_PUZZLE_THEMES[id];
      expect(theme.items).toHaveLength(8);
      expect(new Set(theme.items.map((x) => x.id)).size).toBe(8);
      expect(new Set(theme.items.map((x) => x.icon)).size).toBe(8);
      for (const item of theme.items) {
        expect(item.name.length).toBeGreaterThan(0);
        expect(item.icon.length).toBeGreaterThan(0);
      }
    }
  });

  it('builds 2 complete boards: 4 pairs uses all 8 items once, 6 pairs uses 6 per board', () => {
    const four = buildKidsPuzzleBoards('shapes', 4, 20261224);
    expect(four).toHaveLength(2);
    expect(four.map((b) => b.slots.length)).toEqual([4, 4]);
    expect(new Set([...four[0]!.items, ...four[1]!.items]).size).toBe(8);
    expect(four.every((b) => [...b.slots].sort().join() === [...b.items].sort().join())).toBe(true);
    expect(four.every((b) => [...b.tray].sort().join() === [...b.items].sort().join())).toBe(true);
    expect(four[0]!.placed).toEqual([]);

    const six = buildKidsPuzzleBoards('garden', 6, 20261224);
    expect(six).toHaveLength(2);
    expect(six.map((b) => b.slots.length)).toEqual([6, 6]);
    expect(six.every((b) => new Set(b.tray).size === 6)).toBe(true);
    expect(six.every((b) => [...b.slots].sort().join() === [...b.tray].sort().join())).toBe(true);
  });

  it('is deterministic for the same seed and shuffles differently for another seed', () => {
    const a = createStateKidsPuzzle({ theme: 'sweets', pairs: 4 }, 55);
    const b = createStateKidsPuzzle({ theme: 'sweets', pairs: 4 }, 55);
    const c = createStateKidsPuzzle({ theme: 'sweets', pairs: 4 }, 56);
    expect(a.boards).toEqual(b.boards);
    expect(a.boards.map((x) => x.slots.join('')).join('|')).not.toBe(c.boards.map((x) => x.slots.join('')).join('|'));
    expect(kidsPuzzleSignature({ theme: 'sweets', pairs: 4 }, 55)).toBe('kids-puzzle:sweets:4:55');
  });

  it('boots with 2 boards, 0 matched, no selection and empty hints', () => {
    const s = createStateKidsPuzzle(undefined, 1);
    expect(s.boardIndex).toBe(0);
    expect(s.totalBoards).toBe(2);
    expect(s.perBoard).toBe(4);
    expect(s.total).toBe(8);
    expect(s.status).toBe('playing');
    expect(s.endedReason).toBe('');
    expect(s.selected).toBeNull();
    expect(s.hintId).toBe('');
    expect(s.matched).toBe(0);
    expect(s.score).toBe(0);
    expect(s.wrong).toBe(0);
    expect(s.totalHints).toBe(0);
    expect(currentBoardPlaced(s)).toBe(0);
    expect(currentBoardComplete(s)).toBe(false);
    expect(boardRemainingTray(currentKidsPuzzleBoard(s)!)).toEqual(s.boards[0]!.tray);
  });

  it('select toggles a valid tray shape and rejects placed or unknown ids', () => {
    let s = createStateKidsPuzzle(undefined, 11);
    const id = s.boards[0]!.tray[0]!;
    s = dispatchKidsPuzzle(s, { type: 'select', id });
    expect(s.selected).toBe(id);
    expect(s.lastEvent).toBe('select');
    const toggled = dispatchKidsPuzzle(s, { type: 'select', id });
    expect(toggled.selected).toBeNull();
    expect(toggled.lastEvent).toBe('deselect');
    expect(dispatchKidsPuzzle(s, { type: 'select', id: 'not-a-shape' })).toBe(s);
    expect(dispatchKidsPuzzle(toggled, { type: 'place', slotIndex: 0 })).toBe(toggled);
  });

  it('correct placement scores 50, clears selection and locks the slot', () => {
    let s = createStateKidsPuzzle(undefined, 21);
    const board = s.boards[0]!;
    const slotIndex = 0;
    const id = board.slots[slotIndex]!;
    s = dispatchKidsPuzzle(s, { type: 'select', id });
    s = dispatchKidsPuzzle(s, { type: 'place', slotIndex });
    expect(s.lastEvent).toBe('place-correct');
    expect(s.lastPoints).toBe(50);
    expect(s.score).toBe(50);
    expect(s.matched).toBe(1);
    expect(s.selected).toBeNull();
    expect(s.boards[0]!.placed).toEqual([id]);
    expect(currentBoardPlaced(s)).toBe(1);
    expect(boardRemainingTray(s.boards[0]!).includes(id)).toBe(false);
    // 已放入的槽位再点不扣分也不改变状态
    const other = board.tray.find((x) => x !== id)!;
    s = dispatchKidsPuzzle(s, { type: 'select', id: other });
    const occupied = dispatchKidsPuzzle(s, { type: 'place', slotIndex });
    expect(occupied).toBe(s);
    expect(occupied.wrong).toBe(0);
    expect(occupied.score).toBe(50);
  });

  it('wrong placement costs no heart, clears selection and counts as a mistake', () => {
    let s = createStateKidsPuzzle(undefined, 31);
    const board = s.boards[0]!;
    const selected = board.tray[0]!;
    const wrongSlot = board.slots.findIndex((id) => id !== selected);
    s = dispatchKidsPuzzle(s, { type: 'select', id: selected });
    s = dispatchKidsPuzzle(s, { type: 'place', slotIndex: wrongSlot });
    expect(s.selected).toBeNull();
    expect(s.wrong).toBe(1);
    expect(s.wrongTries).toBe(1);
    expect(s.attemptWrong).toBe(1);
    expect(s.score).toBe(0);
    expect(s.matched).toBe(0);
    expect(s.status).toBe('playing');
    expect(s.lastEvent).toBe('place-wrong');
  });

  it('mistakes before a correct placement reduce that placement by 20% each, floor 40%', () => {
    let s = createStateKidsPuzzle(undefined, 41);
    const board = s.boards[0]!;
    const targetSlot = board.slots.findIndex((id) => id === board.tray[0]);
    const target = board.slots[targetSlot]!;
    const wrongSlot = board.slots.findIndex((id) => id !== target);
    // 第一次选错
    let t = dispatchKidsPuzzle(s, { type: 'select', id: target });
    t = dispatchKidsPuzzle(t, { type: 'place', slotIndex: wrongSlot });
    t = dispatchKidsPuzzle(t, { type: 'select', id: target });
    t = dispatchKidsPuzzle(t, { type: 'place', slotIndex: targetSlot });
    expect(t.lastPoints).toBe(40);
    expect(t.score).toBe(40);
    // 连续两次选错后正确 → 50 × (1 − 0.4) = 30
    const otherSlotA = board.slots.findIndex((id) => id !== target);
    const otherSlotB = board.slots.findIndex((id, i) => id !== target && i !== otherSlotA);
    s = dispatchKidsPuzzle(s, { type: 'select', id: target });
    s = dispatchKidsPuzzle(s, { type: 'place', slotIndex: otherSlotA });
    s = dispatchKidsPuzzle(s, { type: 'select', id: target });
    s = dispatchKidsPuzzle(s, { type: 'place', slotIndex: otherSlotB });
    s = dispatchKidsPuzzle(s, { type: 'select', id: target });
    s = dispatchKidsPuzzle(s, { type: 'place', slotIndex: targetSlot });
    expect(s.lastPoints).toBe(30);
    expect(s.attemptWrong).toBe(0);
    expect(s.wrong).toBe(2);
  });

  it('hint highlights the first remaining tray shape once per board and lowers that placement by 25%', () => {
    let s = createStateKidsPuzzle(undefined, 51);
    const board = s.boards[0]!;
    s = dispatchKidsPuzzle(s, { type: 'hint' });
    expect(s.hintId).toBe(board.tray[0]);
    expect(s.totalHints).toBe(1);
    expect(s.lastEvent).toBe('hint');
    expect(dispatchKidsPuzzle(s, { type: 'hint' })).toBe(s);
    const slotIndex = board.slots.findIndex((id) => id === s.hintId);
    s = dispatchKidsPuzzle(s, { type: 'select', id: s.hintId });
    s = dispatchKidsPuzzle(s, { type: 'place', slotIndex });
    expect(s.lastPoints).toBe(38);
    expect(s.hintId).toBe('');
    expect(s.score).toBe(38);
    expect(s.totalHints).toBe(1);
    expect(s.hintsThisBoard).toBe(1);
    // 同一块板用完一次提示后，即使提示图形已放好也不能再用。
    expect(dispatchKidsPuzzle(s, { type: 'hint' })).toBe(s);
    expect(s.totalHints).toBe(1);
    expect(dispatchKidsPuzzle(s, { type: 'next' })).toBe(s);
    // 补完这块板进入下一块板，提示次数重置，可以再次使用。
    s = solveBoard(s);
    const next = dispatchKidsPuzzle(s, { type: 'next' });
    expect(next.boardIndex).toBe(1);
    expect(next.hintsThisBoard).toBe(0);
    expect(next.hintId).toBe('');
    const hinted = dispatchKidsPuzzle(next, { type: 'hint' });
    expect(hinted.hintsThisBoard).toBe(1);
    expect(hinted.totalHints).toBe(2);
    expect(hinted.hintId).toBe(hinted.boards[1]!.tray[0]);
  });

  it('next only works after the board is complete and advances to board 2 resetting attempt state', () => {
    let s = createStateKidsPuzzle(undefined, 61);
    expect(dispatchKidsPuzzle(s, { type: 'next' })).toBe(s);
    s = solveBoard(s);
    expect(currentBoardComplete(s)).toBe(true);
    expect(s.matched).toBe(4);
    expect(s.score).toBe(200);
    const next = dispatchKidsPuzzle(s, { type: 'next' });
    expect(next.boardIndex).toBe(1);
    expect(next.selected).toBeNull();
    expect(next.hintId).toBe('');
    expect(next.attemptWrong).toBe(0);
    expect(next.lastEvent).toBe('next');
    expect(next.status).toBe('playing');
    expect(next.matched).toBe(4);
    expect(currentBoardComplete(next)).toBe(false);
  });

  it('completing both boards and pressing next ends the round with complete and 3 stars for a clean run', () => {
    let s = createStateKidsPuzzle({ theme: 'garden', pairs: 6 }, 71);
    s = solveBoard(s);
    s = dispatchKidsPuzzle(s, { type: 'next' });
    s = solveBoard(s);
    expect(s.status).toBe('playing');
    s = dispatchKidsPuzzle(s, { type: 'next' });
    expect(s.status).toBe('done');
    expect(s.endedReason).toBe('complete');
    expect(s.lastEvent).toBe('done');
    expect(s.matched).toBe(12);
    expect(s.score).toBe(600);
    expect(s.wrong).toBe(0);
    expect(kidsPuzzleStars(s)).toBe(3);
    expect(dispatchKidsPuzzle(s, { type: 'next' })).toBe(s);
    expect(dispatchKidsPuzzle(s, { type: 'select', id: 'circle' })).toBe(s);
    expect(dispatchKidsPuzzle(s, { type: 'tick', ms: 200 })).toBe(s);
  });

  it('stars drop by accuracy, wrong tries never block progress, and reset starts fresh', () => {
    let s = createStateKidsPuzzle(undefined, 81);
    const board = s.boards[0]!;
    const target = board.slots[0]!;
    const wrongSlot = board.slots.findIndex((id) => id !== target);
    s = dispatchKidsPuzzle(s, { type: 'select', id: target });
    s = dispatchKidsPuzzle(s, { type: 'place', slotIndex: wrongSlot });
    s = solveBoard(s);
    s = dispatchKidsPuzzle(s, { type: 'next' });
    s = solveBoard(s);
    s = dispatchKidsPuzzle(s, { type: 'next' });
    expect(s.status).toBe('done');
    expect(s.matched).toBe(8);
    expect(s.wrong).toBe(1);
    expect(kidsPuzzleStars(s)).toBe(2);
    const reset = dispatchKidsPuzzle(s, { type: 'reset', seed: 82 });
    expect(reset.seed).toBe(82);
    expect(reset.boardIndex).toBe(0);
    expect(reset.matched).toBe(0);
    expect(reset.score).toBe(0);
    expect(reset.status).toBe('playing');
    expect(kidsPuzzleStars(s)).toBe(2);
    expect(kidsPuzzleStars(reset)).toBe(0);
    expect(dispatchKidsPuzzle(reset, { type: 'place', slotIndex: 0 })).toBe(reset);
    expect(dispatchKidsPuzzle(reset, { type: 'place', slotIndex: 99 })).toBe(reset);
  });
});