import { describe, expect, it } from 'vitest';
import {
  KIDS_LITERACY_PACKS,
  KIDS_LITERACY_PACK_IDS,
  KIDS_LITERACY_TOTAL,
  buildKidsLiteracyRound,
  createStateKidsLiteracy,
  currentKidsLiteracyQuestion,
  dispatchKidsLiteracy,
  kidsLiteracySignature,
  literacyPinyinVisible,
  literacyStars,
  normalizeConfigKidsLiteracy,
  type StateKidsLiteracy,
} from '../src/index';

function pickWrong(state: StateKidsLiteracy): number {
  const q = currentKidsLiteracyQuestion(state)!;
  return q.options.findIndex((_, i) => i !== q.answer && !state.tried.includes(i));
}

function pickRight(state: StateKidsLiteracy): number {
  return currentKidsLiteracyQuestion(state)!.answer;
}

describe('kernel-kids-literacy 儿童识字内核', () => {
  it('normalizes pack/mode with nature/guided fallback', () => {
    expect(normalizeConfigKidsLiteracy(undefined)).toEqual({ pack: 'nature', mode: 'guided' });
    expect(normalizeConfigKidsLiteracy({ pack: 'animals', mode: 'solo' })).toEqual({ pack: 'animals', mode: 'solo' });
    expect(normalizeConfigKidsLiteracy({ pack: 'no', mode: 'no' })).toEqual({ pack: 'nature', mode: 'guided' });
  });

  it('ships 3 packs x 8 unique common characters with pinyin, word, meaning and icon', () => {
    expect(KIDS_LITERACY_PACK_IDS).toEqual(['nature', 'daily', 'animals']);
    const allChars = new Set<string>();
    for (const id of KIDS_LITERACY_PACK_IDS) {
      const pack = KIDS_LITERACY_PACKS[id];
      expect(pack.items).toHaveLength(8);
      expect(new Set(pack.items.map((x) => x.id)).size).toBe(8);
      expect(new Set(pack.items.map((x) => x.char)).size).toBe(8);
      for (const item of pack.items) {
        expect(Array.from(item.char)).toHaveLength(1);
        expect(item.pinyin.length).toBeGreaterThan(0);
        expect(item.pinyin).toBe(item.pinyin.toLowerCase());
        expect(item.word).toContain(item.char);
        expect(item.meaning.length).toBeGreaterThan(8);
        expect(item.icon.length).toBeGreaterThan(0);
        allChars.add(item.char);
      }
    }
    expect(allChars.size).toBe(24);
  });

  it('builds an 8-question round with 3 unique choices and an exact answer', () => {
    for (const pack of KIDS_LITERACY_PACK_IDS) {
      for (let seed = 1; seed <= 5; seed += 1) {
        const round = buildKidsLiteracyRound(pack, seed);
        expect(round).toHaveLength(KIDS_LITERACY_TOTAL);
        expect(new Set(round.map((q) => q.item.id)).size).toBe(8);
        for (const q of round) {
          expect(q.options).toHaveLength(3);
          expect(new Set(q.options).size).toBe(3);
          expect(q.options[q.answer]).toBe(q.item.char);
        }
      }
    }
  });

  it('is deterministic for the same seed and differs for another seed', () => {
    const a = createStateKidsLiteracy({ pack: 'daily', mode: 'guided' }, 12);
    const b = createStateKidsLiteracy({ pack: 'daily', mode: 'guided' }, 12);
    const c = createStateKidsLiteracy({ pack: 'daily', mode: 'guided' }, 13);
    expect(a.questions).toEqual(b.questions);
    expect(a.questions.map((q) => q.item.id).join('|')).not.toBe(c.questions.map((q) => q.item.id).join('|'));
    expect(kidsLiteracySignature({ pack: 'daily', mode: 'guided' }, 12)).toBe('kids-literacy:daily:guided:12');
  });

  it('boots cleanly with no hearts and guided pinyin visible', () => {
    const s = createStateKidsLiteracy(undefined, 7);
    expect(s.status).toBe('playing');
    expect(s.endedReason).toBe('');
    expect(s.index).toBe(0);
    expect(s.total).toBe(8);
    expect(s.score).toBe(0);
    expect(s.correct).toBe(0);
    expect(s.wrong).toBe(0);
    expect(s.firstTryCorrect).toBe(0);
    expect(s.mode).toBe('guided');
    expect(literacyPinyinVisible(s)).toBe(true);
    expect(literacyStars(s)).toBe(0);
  });

  it('wrong pick disables that choice, never ends the game and lets the child retry', () => {
    let s = createStateKidsLiteracy({ pack: 'nature', mode: 'guided' }, 17);
    const wrong = pickWrong(s);
    s = dispatchKidsLiteracy(s, { type: 'pick', option: wrong });
    expect(s.status).toBe('playing');
    expect(s.answered).toBe(false);
    expect(s.wrong).toBe(1);
    expect(s.tried).toEqual([wrong]);
    expect(s.streak).toBe(0);
    expect(s.lastEvent).toBe('pick-wrong');
    expect(dispatchKidsLiteracy(s, { type: 'pick', option: wrong })).toBe(s);
    s = dispatchKidsLiteracy(s, { type: 'pick', option: pickRight(s) });
    expect(s.answered).toBe(true);
    expect(s.correct).toBe(1);
    expect(s.firstTryCorrect).toBe(0);
    expect(s.lastPoints).toBe(8);
    expect(s.lastEvent).toBe('pick-correct');
  });

  it('first-try correct gives 10 points and increases by 10% per streak (cap x2)', () => {
    let s = createStateKidsLiteracy({ pack: 'nature', mode: 'guided' }, 27);
    s = dispatchKidsLiteracy(s, { type: 'pick', option: pickRight(s) });
    expect(s.lastPoints).toBe(10);
    expect(s.firstTryCorrect).toBe(1);
    s = dispatchKidsLiteracy(s, { type: 'next' });
    s = dispatchKidsLiteracy(s, { type: 'pick', option: pickRight(s) });
    expect(s.lastPoints).toBe(11);
    s = dispatchKidsLiteracy(s, { type: 'next' });
    s = dispatchKidsLiteracy(s, { type: 'pick', option: pickRight(s) });
    expect(s.lastPoints).toBe(12);
    expect(s.score).toBe(33);
    expect(s.firstTryCorrect).toBe(3);
    expect(s.streak).toBe(3);
    expect(s.bestStreak).toBe(3);
  });

  it('guided mode shows pinyin from the start and ignores the hint action', () => {
    let s = createStateKidsLiteracy({ pack: 'daily', mode: 'guided' }, 37);
    expect(literacyPinyinVisible(s)).toBe(true);
    s = dispatchKidsLiteracy(s, { type: 'hint' });
    expect(s.hintsUsed).toBe(0);
    expect(s.revealed).toBe(false);
    expect(s.lastEvent).toBe('');
  });

  it('solo mode hides pinyin until answered or hinted', () => {
    let s = createStateKidsLiteracy({ pack: 'daily', mode: 'solo' }, 47);
    expect(literacyPinyinVisible(s)).toBe(false);
    s = dispatchKidsLiteracy(s, { type: 'hint' });
    expect(s.revealed).toBe(true);
    expect(s.hintsUsed).toBe(1);
    expect(s.totalHints).toBe(1);
    expect(literacyPinyinVisible(s)).toBe(true);
    expect(s.lastEvent).toBe('hint');
    expect(dispatchKidsLiteracy(s, { type: 'hint' })).toBe(s);
    s = dispatchKidsLiteracy(s, { type: 'pick', option: pickRight(s) });
    expect(s.lastPoints).toBe(8);
    expect(s.firstTryCorrect).toBe(0);
  });

  it('solo mode without hint scores full points and counts as first try', () => {
    let s = createStateKidsLiteracy({ pack: 'animals', mode: 'solo' }, 57);
    s = dispatchKidsLiteracy(s, { type: 'pick', option: pickRight(s) });
    expect(s.lastPoints).toBe(10);
    expect(s.firstTryCorrect).toBe(1);
    expect(literacyPinyinVisible(s)).toBe(true);
  });

  it('after a wrong pick, a correct pick in solo mode still hides pinyin until answered', () => {
    let s = createStateKidsLiteracy({ pack: 'animals', mode: 'solo' }, 67);
    expect(literacyPinyinVisible(s)).toBe(false);
    s = dispatchKidsLiteracy(s, { type: 'pick', option: pickWrong(s) });
    expect(literacyPinyinVisible(s)).toBe(false);
    s = dispatchKidsLiteracy(s, { type: 'pick', option: pickRight(s) });
    expect(literacyPinyinVisible(s)).toBe(true);
    expect(s.lastPoints).toBe(8);
    expect(s.firstTryCorrect).toBe(0);
  });

  it('next clears per-question state while preserving score, streak and first-try count', () => {
    let s = createStateKidsLiteracy({ pack: 'nature', mode: 'guided' }, 77);
    s = dispatchKidsLiteracy(s, { type: 'pick', option: pickWrong(s) });
    s = dispatchKidsLiteracy(s, { type: 'pick', option: pickRight(s) });
    s = dispatchKidsLiteracy(s, { type: 'next' });
    expect(s.index).toBe(1);
    expect(s.answered).toBe(false);
    expect(s.picked).toBe(-1);
    expect(s.tried).toEqual([]);
    expect(s.revealed).toBe(false);
    expect(s.lastEvent).toBe('next');
    expect(s.score).toBe(8);
    expect(s.correct).toBe(1);
    expect(s.wrong).toBe(1);
    expect(s.firstTryCorrect).toBe(0);
  });

  it('finishing all 8 questions ends with complete and stars by first-try count', () => {
    let s = createStateKidsLiteracy({ pack: 'animals', mode: 'guided' }, 87);
    for (let i = 0; i < 8; i += 1) {
      s = dispatchKidsLiteracy(s, { type: 'pick', option: pickRight(s) });
      s = dispatchKidsLiteracy(s, { type: 'next' });
    }
    expect(s.status).toBe('done');
    expect(s.endedReason).toBe('complete');
    expect(s.lastEvent).toBe('done');
    expect(s.index).toBe(7);
    expect(s.correct).toBe(8);
    expect(s.firstTryCorrect).toBe(8);
    expect(s.score).toBe(10 + 11 + 12 + 13 + 14 + 15 + 16 + 17);
    expect(literacyStars(s)).toBe(3);
    expect(dispatchKidsLiteracy(s, { type: 'next' })).toBe(s);
    expect(dispatchKidsLiteracy(s, { type: 'pick', option: 0 })).toBe(s);
  });

  it('a run with two wrong attempts still finishes and can drop to 2 stars but never 0', () => {
    let s = createStateKidsLiteracy({ pack: 'nature', mode: 'guided' }, 97);
    for (let i = 0; i < 8; i += 1) {
      if (i === 0 || i === 1) s = dispatchKidsLiteracy(s, { type: 'pick', option: pickWrong(s) });
      s = dispatchKidsLiteracy(s, { type: 'pick', option: pickRight(s) });
      s = dispatchKidsLiteracy(s, { type: 'next' });
    }
    expect(s.status).toBe('done');
    expect(s.correct).toBe(8);
    expect(s.firstTryCorrect).toBe(6);
    expect(literacyStars(s)).toBe(2);
    expect(dispatchKidsLiteracy(s, { type: 'tick', ms: 300 })).toBe(s);
  });

  it('tick only runs while playing and reset starts a fresh round with the new seed', () => {
    let s = createStateKidsLiteracy({ pack: 'daily', mode: 'guided' }, 107);
    s = dispatchKidsLiteracy(s, { type: 'tick', ms: 500 });
    s = dispatchKidsLiteracy(s, { type: 'tick', ms: 250 });
    expect(s.elapsedMs).toBe(750);
    expect(dispatchKidsLiteracy(s, { type: 'tick', ms: -1 })).toBe(s);
    s = dispatchKidsLiteracy(s, { type: 'reset', seed: 108 });
    expect(s.seed).toBe(108);
    expect(s.score).toBe(0);
    expect(s.elapsedMs).toBe(0);
    expect(literacyStars(s)).toBe(0);
    expect(dispatchKidsLiteracy(s, { type: 'pick', option: 9 })).toBe(s);
  });
});