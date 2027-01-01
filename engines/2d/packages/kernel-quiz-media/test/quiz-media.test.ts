import { describe, expect, it } from 'vitest';
import {
  QUIZ_MEDIA_PACKS,
  QUIZ_MEDIA_PACK_IDS,
  QUIZ_MEDIA_TOTAL,
  buildQuizMediaRound,
  createStateQuizMedia,
  currentQuizMediaQuestion,
  dispatchQuizMedia,
  normalizeConfigQuizMedia,
  quizMediaSignature,
  quizMediaStars,
  type StateQuizMedia,
} from '../src/index';

function pickWrong(state: StateQuizMedia): number {
  const q = currentQuizMediaQuestion(state)!;
  return q.options.findIndex((_, i) => i !== q.answer && !state.tried.includes(i));
}

function pickRight(state: StateQuizMedia): number {
  return currentQuizMediaQuestion(state)!.answer;
}

describe('kernel-quiz-media 声画猜谜内核', () => {
  it('normalizes packs and modes with meadow/relaxed fallback', () => {
    expect(normalizeConfigQuizMedia(undefined)).toEqual({ pack: 'meadow', mode: 'relaxed' });
    expect(normalizeConfigQuizMedia({ pack: 'night', mode: 'challenge' })).toEqual({ pack: 'night', mode: 'challenge' });
    expect(normalizeConfigQuizMedia({ pack: 'bad', mode: 'bad' })).toEqual({ pack: 'meadow', mode: 'relaxed' });
  });

  it('ships three original packs with 8 unique items, 4 sound + 4 silhouette each', () => {
    expect(QUIZ_MEDIA_PACK_IDS).toEqual(['meadow', 'town', 'night']);
    for (const id of QUIZ_MEDIA_PACK_IDS) {
      const pack = QUIZ_MEDIA_PACKS[id];
      expect(pack.items).toHaveLength(8);
      expect(new Set(pack.items.map((x) => x.id)).size).toBe(8);
      expect(new Set(pack.items.map((x) => x.name)).size).toBe(8);
      expect(pack.items.filter((x) => x.clue === 'sound')).toHaveLength(4);
      expect(pack.items.filter((x) => x.clue === 'silhouette')).toHaveLength(4);
      for (const item of pack.items) {
        expect(item.icon.length).toBeGreaterThan(0);
        expect(item.hint.length).toBeGreaterThan(0);
        expect(item.explain.length).toBeGreaterThan(0);
        if (item.clue === 'sound') expect(item.motif?.length).toBeGreaterThan(0);
      }
      expect(new Set(pack.items.filter((x) => x.clue === 'sound').map((x) => x.motif)).size).toBe(4);
    }
  });

  it('builds an 8-question round with four unique options and an exact answer', () => {
    for (const pack of QUIZ_MEDIA_PACK_IDS) {
      const round = buildQuizMediaRound(pack, 20261224);
      expect(round).toHaveLength(QUIZ_MEDIA_TOTAL);
      expect(new Set(round.map((q) => q.item.id)).size).toBe(8);
      for (const q of round) {
        expect(q.options).toHaveLength(4);
        expect(new Set(q.options).size).toBe(4);
        expect(q.options[q.answer]).toBe(q.item.name);
      }
    }
  });

  it('is deterministic for the same seed and reshuffles for another seed', () => {
    const a = createStateQuizMedia({ pack: 'town', mode: 'relaxed' }, 77);
    const b = createStateQuizMedia({ pack: 'town', mode: 'relaxed' }, 77);
    const c = createStateQuizMedia({ pack: 'town', mode: 'relaxed' }, 78);
    expect(a.questions).toEqual(b.questions);
    expect(a.questions.map((q) => q.item.id).join('|')).not.toBe(c.questions.map((q) => q.item.id).join('|'));
  });

  it('relaxed boots with 3 lives / 1 hint and challenge with 2 lives / 1 hint', () => {
    const relaxed = createStateQuizMedia({ pack: 'meadow', mode: 'relaxed' }, 1);
    const challenge = createStateQuizMedia({ pack: 'meadow', mode: 'challenge' }, 1);
    expect(relaxed.lives).toBe(3);
    expect(relaxed.maxLives).toBe(3);
    expect(relaxed.maxHints).toBe(1);
    expect(challenge.lives).toBe(2);
    expect(challenge.maxHints).toBe(1);
    expect(relaxed.index).toBe(0);
    expect(relaxed.score).toBe(0);
    expect(relaxed.status).toBe('playing');
    expect(quizMediaSignature({ pack: 'meadow', mode: 'relaxed' }, 1)).toBe('quiz-media:meadow:relaxed:1');
  });

  it('a wrong pick costs a heart, disables that option, resets streak and reveals the answer', () => {
    let s = createStateQuizMedia({ pack: 'meadow', mode: 'relaxed' }, 5);
    const wrong = pickWrong(s);
    s = dispatchQuizMedia(s, { type: 'pick', option: wrong });
    expect(s.lives).toBe(2);
    expect(s.wrong).toBe(1);
    expect(s.streak).toBe(0);
    expect(s.answered).toBe(false);
    expect(s.tried).toEqual([wrong]);
    expect(s.lastEvent).toBe('pick-wrong');
    expect(s.lastAnswer).toBe(currentQuizMediaQuestion(s)!.answer);
    expect(s.picked).toBe(wrong);
    const again = dispatchQuizMedia(s, { type: 'pick', option: wrong });
    expect(again).toBe(s);
    expect(again.lives).toBe(2);
  });

  it('a correct pick scores 100 at streak 1, locks the question and keeps options intact', () => {
    let s = createStateQuizMedia({ pack: 'meadow', mode: 'relaxed' }, 5);
    const right = pickRight(s);
    s = dispatchQuizMedia(s, { type: 'pick', option: right });
    expect(s.answered).toBe(true);
    expect(s.picked).toBe(right);
    expect(s.lastCorrect).toBe(true);
    expect(s.lastPoints).toBe(100);
    expect(s.score).toBe(100);
    expect(s.streak).toBe(1);
    expect(s.bestStreak).toBe(1);
    expect(s.correct).toBe(1);
    expect(s.lastEvent).toBe('pick-correct');
    expect(dispatchQuizMedia(s, { type: 'pick', option: (right + 1) % 4 })).toBe(s);
  });

  it('hint reveals once per question, costs 25% and is rejected after answering', () => {
    let s = createStateQuizMedia({ pack: 'town', mode: 'relaxed' }, 11);
    s = dispatchQuizMedia(s, { type: 'hint' });
    expect(s.revealed).toBe(true);
    expect(s.hintsUsed).toBe(1);
    expect(s.totalHints).toBe(1);
    expect(s.lastEvent).toBe('hint');
    const again = dispatchQuizMedia(s, { type: 'hint' });
    expect(again).toBe(s);
    s = dispatchQuizMedia(s, { type: 'pick', option: pickRight(s) });
    expect(s.lastPoints).toBe(75);
    expect(s.score).toBe(75);
  });

  it('wrong + hint stacks penalties to 55 points on the first question', () => {
    let s = createStateQuizMedia({ pack: 'night', mode: 'relaxed' }, 21);
    s = dispatchQuizMedia(s, { type: 'pick', option: pickWrong(s) });
    s = dispatchQuizMedia(s, { type: 'hint' });
    s = dispatchQuizMedia(s, { type: 'pick', option: pickRight(s) });
    expect(s.lastPoints).toBe(55);
    expect(s.lives).toBe(2);
    expect(s.correct).toBe(1);
    expect(s.lastEvent).toBe('pick-correct');
  });

  it('challenge base is 120 and streak raises the award by 20% per extra correct', () => {
    let s = createStateQuizMedia({ pack: 'meadow', mode: 'challenge' }, 31);
    s = dispatchQuizMedia(s, { type: 'pick', option: pickRight(s) });
    expect(s.lastPoints).toBe(120);
    s = dispatchQuizMedia(s, { type: 'next' });
    s = dispatchQuizMedia(s, { type: 'pick', option: pickRight(s) });
    expect(s.lastPoints).toBe(144);
    expect(s.streak).toBe(2);
    expect(s.bestStreak).toBe(2);
    expect(s.score).toBe(264);
  });

  it('losing the last heart ends the round with out-of-lives', () => {
    let s = createStateQuizMedia({ pack: 'meadow', mode: 'challenge' }, 41);
    s = dispatchQuizMedia(s, { type: 'pick', option: pickWrong(s) });
    expect(s.lives).toBe(1);
    expect(s.status).toBe('playing');
    s = dispatchQuizMedia(s, { type: 'pick', option: pickWrong(s) });
    expect(s.lives).toBe(0);
    expect(s.status).toBe('done');
    expect(s.endedReason).toBe('out-of-lives');
    expect(s.lastEvent).toBe('out-of-lives');
    expect(dispatchQuizMedia(s, { type: 'next' })).toBe(s);
    expect(dispatchQuizMedia(s, { type: 'pick', option: 0 })).toBe(s);
  });

  it('next resets per-question fields but keeps score, streak and best streak', () => {
    let s = createStateQuizMedia({ pack: 'meadow', mode: 'relaxed' }, 51);
    s = dispatchQuizMedia(s, { type: 'next' });
    expect(s.index).toBe(0);
    s = dispatchQuizMedia(s, { type: 'hint' });
    s = dispatchQuizMedia(s, { type: 'pick', option: pickRight(s) });
    s = dispatchQuizMedia(s, { type: 'next' });
    expect(s.index).toBe(1);
    expect(s.answered).toBe(false);
    expect(s.picked).toBe(-1);
    expect(s.tried).toEqual([]);
    expect(s.hintsUsed).toBe(0);
    expect(s.revealed).toBe(false);
    expect(s.lastEvent).toBe('next');
    expect(s.score).toBe(75);
    expect(s.streak).toBe(1);
    expect(s.correct).toBe(1);
  });

  it('finishing the eighth question ends with complete and 3 stars for a perfect run', () => {
    let s = createStateQuizMedia({ pack: 'night', mode: 'relaxed' }, 61);
    for (let i = 0; i < 8; i += 1) {
      s = dispatchQuizMedia(s, { type: 'pick', option: pickRight(s) });
      s = dispatchQuizMedia(s, { type: 'next' });
    }
    expect(s.status).toBe('done');
    expect(s.endedReason).toBe('complete');
    expect(s.lastEvent).toBe('done');
    expect(s.index).toBe(7);
    expect(s.correct).toBe(8);
    expect(s.bestStreak).toBe(8);
    expect(s.score).toBeCloseTo(100 + 120 + 140 + 160 + 180 + 200 + 220 + 240, 5);
    expect(quizMediaStars(s)).toBe(3);
  });

  it('stars reflect accuracy and tick only accumulates while playing', () => {
    let s = createStateQuizMedia({ pack: 'meadow', mode: 'relaxed' }, 71);
    s = dispatchQuizMedia(s, { type: 'tick', ms: 1250 });
    expect(s.elapsedMs).toBe(1250);
    expect(dispatchQuizMedia(s, { type: 'tick', ms: -5 })).toBe(s);
    s = dispatchQuizMedia(s, { type: 'reset', seed: 72 });
    expect(s.index).toBe(0);
    expect(s.score).toBe(0);
    expect(s.elapsedMs).toBe(0);
    expect(s.seed).toBe(72);
    expect(quizMediaStars(s)).toBe(0);
    expect(dispatchQuizMedia(s, { type: 'pick', option: 99 })).toBe(s);
  });
});