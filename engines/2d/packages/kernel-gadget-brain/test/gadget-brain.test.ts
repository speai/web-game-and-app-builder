import { describe, expect, it } from 'vitest';
import {
  GADGET_BRAIN_PACKS,
  GADGET_BRAIN_PACK_IDS,
  GADGET_BRAIN_TOTAL,
  buildGadgetBrainRound,
  createStateGadgetBrain,
  currentGadgetBrainQuestion,
  dispatchGadgetBrain,
  gadgetBrainOptionHealth,
  gadgetBrainSignature,
  gadgetBrainStars,
  normalizeConfigGadgetBrain,
  type StateGadgetBrain,
} from '../src/index';

function pickWrong(state: StateGadgetBrain): number {
  const q = currentGadgetBrainQuestion(state)!;
  return q.options.findIndex((_, i) => i !== q.answer && !state.tried.includes(i));
}

function pickRight(state: StateGadgetBrain): number {
  return currentGadgetBrainQuestion(state)!.answer;
}

describe('kernel-gadget-brain 脑洞解谜内核', () => {
  it('normalizes pack/mode with daily/relaxed fallback', () => {
    expect(normalizeConfigGadgetBrain(undefined)).toEqual({ pack: 'daily', mode: 'relaxed' });
    expect(normalizeConfigGadgetBrain({ pack: 'words', mode: 'challenge' })).toEqual({ pack: 'words', mode: 'challenge' });
    expect(normalizeConfigGadgetBrain({ pack: 'x', mode: 'y' })).toEqual({ pack: 'daily', mode: 'relaxed' });
  });

  it('ships three original packs of 8 riddles with 4 unique options and a valid answer', () => {
    expect(GADGET_BRAIN_PACK_IDS).toEqual(['daily', 'nature', 'words']);
    for (const id of GADGET_BRAIN_PACK_IDS) {
      const pack = GADGET_BRAIN_PACKS[id];
      expect(pack.riddles).toHaveLength(8);
      expect(new Set(pack.riddles.map((r) => r.id)).size).toBe(8);
      for (const r of pack.riddles) {
        expect(r.tag.length).toBeGreaterThan(0);
        expect(r.prompt.length).toBeGreaterThan(12);
        expect(r.hint.length).toBeGreaterThan(4);
        expect(r.explain.length).toBeGreaterThan(10);
        expect(r.options).toHaveLength(4);
        expect(new Set(r.options).size).toBe(4);
        expect(r.answer).toBeGreaterThanOrEqual(0);
        expect(r.answer).toBeLessThan(4);
      }
    }
    expect(gadgetBrainOptionHealth().duplicate).toEqual([]);
  });

  it('builds an 8-question shuffled round with four unique options and an exact answer', () => {
    for (const pack of GADGET_BRAIN_PACK_IDS) {
      for (let seed = 1; seed <= 8; seed += 1) {
        const round = buildGadgetBrainRound(pack, seed);
        expect(round).toHaveLength(GADGET_BRAIN_TOTAL);
        expect(new Set(round.map((q) => q.riddle.id)).size).toBe(8);
        for (const q of round) {
          expect(q.options).toHaveLength(4);
          expect(new Set(q.options).size).toBe(4);
          expect(q.options[q.answer]).toBe(q.riddle.options[q.riddle.answer]);
        }
      }
    }
  });

  it('is deterministic for the same seed and differs for another seed', () => {
    const a = createStateGadgetBrain({ pack: 'nature', mode: 'relaxed' }, 9);
    const b = createStateGadgetBrain({ pack: 'nature', mode: 'relaxed' }, 9);
    const c = createStateGadgetBrain({ pack: 'nature', mode: 'relaxed' }, 10);
    expect(a.questions).toEqual(b.questions);
    expect(a.questions.map((q) => q.riddle.id).join('|')).not.toBe(c.questions.map((q) => q.riddle.id).join('|'));
    expect(gadgetBrainSignature({ pack: 'nature', mode: 'relaxed' }, 9)).toBe('gadget-brain:nature:relaxed:9');
  });

  it('boots relaxed with 3 hearts and challenge with 2 hearts, both 1 hint', () => {
    const a = createStateGadgetBrain(undefined, 1);
    const b = createStateGadgetBrain({ pack: 'daily', mode: 'challenge' }, 1);
    expect(a.lives).toBe(3);
    expect(a.maxLives).toBe(3);
    expect(a.maxHints).toBe(1);
    expect(b.lives).toBe(2);
    expect(a.status).toBe('playing');
    expect(a.score).toBe(0);
    expect(a.index).toBe(0);
  });

  it('wrong pick costs one heart, disables the option but lets the player try again', () => {
    let s = createStateGadgetBrain({ pack: 'daily', mode: 'relaxed' }, 15);
    const wrong = pickWrong(s);
    s = dispatchGadgetBrain(s, { type: 'pick', option: wrong });
    expect(s.lives).toBe(2);
    expect(s.wrong).toBe(1);
    expect(s.answered).toBe(false);
    expect(s.tried).toEqual([wrong]);
    expect(s.lastEvent).toBe('pick-wrong');
    expect(s.lastAnswer).toBe(-1);
    const same = dispatchGadgetBrain(s, { type: 'pick', option: wrong });
    expect(same).toBe(s);
    s = dispatchGadgetBrain(s, { type: 'pick', option: pickRight(s) });
    expect(s.answered).toBe(true);
    expect(s.lastPoints).toBe(80);
    expect(s.correct).toBe(1);
    expect(s.streak).toBe(1);
    expect(s.lastEvent).toBe('pick-correct');
  });

  it('hint reveals once and reduces the next correct award by 25%', () => {
    let s = createStateGadgetBrain({ pack: 'words', mode: 'relaxed' }, 25);
    s = dispatchGadgetBrain(s, { type: 'hint' });
    expect(s.revealed).toBe(true);
    expect(s.hintsUsed).toBe(1);
    expect(s.totalHints).toBe(1);
    expect(s.lastEvent).toBe('hint');
    expect(dispatchGadgetBrain(s, { type: 'hint' })).toBe(s);
    s = dispatchGadgetBrain(s, { type: 'pick', option: pickRight(s) });
    expect(s.lastPoints).toBe(75);
    expect(s.score).toBe(75);
  });

  it('wrong + hint + correct stacks to 55 on the first question', () => {
    let s = createStateGadgetBrain({ pack: 'nature', mode: 'relaxed' }, 35);
    s = dispatchGadgetBrain(s, { type: 'pick', option: pickWrong(s) });
    s = dispatchGadgetBrain(s, { type: 'hint' });
    s = dispatchGadgetBrain(s, { type: 'pick', option: pickRight(s) });
    expect(s.lastPoints).toBe(55);
    expect(s.lives).toBe(2);
    expect(s.correct).toBe(1);
  });

  it('two wrong picks in the same question stack 40% off', () => {
    let s = createStateGadgetBrain({ pack: 'daily', mode: 'relaxed' }, 45);
    s = dispatchGadgetBrain(s, { type: 'pick', option: pickWrong(s) });
    s = dispatchGadgetBrain(s, { type: 'pick', option: pickWrong(s) });
    expect(s.lives).toBe(1);
    expect(s.tried).toHaveLength(2);
    expect(s.wrong).toBe(2);
    s = dispatchGadgetBrain(s, { type: 'pick', option: pickRight(s) });
    expect(s.lastPoints).toBe(60);
  });

  it('challenge base is 120 and streak builds 120 → 144 → 168', () => {
    let s = createStateGadgetBrain({ pack: 'words', mode: 'challenge' }, 55);
    s = dispatchGadgetBrain(s, { type: 'pick', option: pickRight(s) });
    expect(s.lastPoints).toBe(120);
    s = dispatchGadgetBrain(s, { type: 'next' });
    s = dispatchGadgetBrain(s, { type: 'pick', option: pickRight(s) });
    expect(s.lastPoints).toBe(144);
    s = dispatchGadgetBrain(s, { type: 'next' });
    s = dispatchGadgetBrain(s, { type: 'pick', option: pickRight(s) });
    expect(s.lastPoints).toBe(168);
    expect(s.score).toBe(432);
    expect(s.bestStreak).toBe(3);
  });

  it('a wrong pick resets the streak to zero but keeps bestStreak', () => {
    let s = createStateGadgetBrain({ pack: 'daily', mode: 'relaxed' }, 65);
    s = dispatchGadgetBrain(s, { type: 'pick', option: pickRight(s) });
    s = dispatchGadgetBrain(s, { type: 'next' });
    s = dispatchGadgetBrain(s, { type: 'pick', option: pickRight(s) });
    expect(s.streak).toBe(2);
    s = dispatchGadgetBrain(s, { type: 'next' });
    s = dispatchGadgetBrain(s, { type: 'pick', option: pickWrong(s) });
    expect(s.streak).toBe(0);
    expect(s.bestStreak).toBe(2);
  });

  it('losing all hearts ends the round immediately with out-of-lives', () => {
    let s = createStateGadgetBrain({ pack: 'daily', mode: 'challenge' }, 75);
    s = dispatchGadgetBrain(s, { type: 'pick', option: pickWrong(s) });
    expect(s.status).toBe('playing');
    s = dispatchGadgetBrain(s, { type: 'pick', option: pickWrong(s) });
    expect(s.lives).toBe(0);
    expect(s.status).toBe('done');
    expect(s.endedReason).toBe('out-of-lives');
    expect(s.lastEvent).toBe('out-of-lives');
    expect(dispatchGadgetBrain(s, { type: 'next' })).toBe(s);
    expect(dispatchGadgetBrain(s, { type: 'hint' })).toBe(s);
  });

  it('finishing all 8 questions ends with complete, stars and frozen tick', () => {
    let s = createStateGadgetBrain({ pack: 'words', mode: 'relaxed' }, 85);
    for (let i = 0; i < 8; i += 1) {
      s = dispatchGadgetBrain(s, { type: 'pick', option: pickRight(s) });
      s = dispatchGadgetBrain(s, { type: 'next' });
    }
    expect(s.status).toBe('done');
    expect(s.endedReason).toBe('complete');
    expect(s.lastEvent).toBe('done');
    expect(s.correct).toBe(8);
    expect(s.bestStreak).toBe(8);
    expect(s.score).toBe(1360);
    expect(gadgetBrainStars(s)).toBe(3);
    expect(dispatchGadgetBrain(s, { type: 'tick', ms: 500 })).toBe(s);
  });

  it('tick accumulates while playing and reset rebuilds with the requested seed', () => {
    let s = createStateGadgetBrain({ pack: 'daily', mode: 'relaxed' }, 95);
    s = dispatchGadgetBrain(s, { type: 'tick', ms: 400 });
    s = dispatchGadgetBrain(s, { type: 'tick', ms: 250 });
    expect(s.elapsedMs).toBe(650);
    expect(dispatchGadgetBrain(s, { type: 'tick', ms: -2 })).toBe(s);
    s = dispatchGadgetBrain(s, { type: 'reset', seed: 96 });
    expect(s.seed).toBe(96);
    expect(s.elapsedMs).toBe(0);
    expect(s.score).toBe(0);
    expect(gadgetBrainStars(s)).toBe(0);
    expect(dispatchGadgetBrain(s, { type: 'pick', option: 9 })).toBe(s);
  });
});