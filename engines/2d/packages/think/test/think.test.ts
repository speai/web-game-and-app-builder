import { describe, expect, it } from 'vitest';
import {
  buildChoices,
  canUseHint,
  cluePoints,
  gradeStars,
  hintsRemaining,
  pickRoundQuestions,
  shuffleChoices,
  thinkRng,
} from '../src/index';

const pool = Array.from({ length: 12 }, (_, i) => `题${i + 1}`);

describe('@games/think 猜谜 / 认知共用底座', () => {
  it('thinkRng 对同一标签与 seed 稳定，对不同标签相互独立', () => {
    const a = thinkRng('media', 42);
    const b = thinkRng('media', 42);
    const c = thinkRng('brain', 42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(a()).not.toBe(c());
  });

  it('pickRoundQuestions 按 seed 稳定抽题且无重复', () => {
    const r1 = pickRoundQuestions(pool, 8, thinkRng('pick', 7));
    const r2 = pickRoundQuestions(pool, 8, thinkRng('pick', 7));
    const r3 = pickRoundQuestions(pool, 8, thinkRng('pick', 8));
    expect(r1).toEqual(r2);
    expect(r1).toHaveLength(8);
    expect(new Set(r1).size).toBe(8);
    expect(r1.join('|')).not.toBe(r3.join('|'));
  });

  it('pickRoundQuestions 对 count 做边界夹取，空池返回空数组', () => {
    expect(pickRoundQuestions([], 5, thinkRng('empty', 1))).toEqual([]);
    expect(pickRoundQuestions(pool, 0, thinkRng('zero', 1))).toEqual([]);
    expect(pickRoundQuestions(pool, -3, thinkRng('neg', 1))).toEqual([]);
    expect(pickRoundQuestions(pool, 999, thinkRng('big', 1))).toHaveLength(12);
    expect(pickRoundQuestions(pool, Number.NaN, thinkRng('nan', 1))).toEqual([]);
  });

  it('shuffleChoices 保留全部选项并精确追踪正确答案', () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const original = ['甲', '乙', '丙', '丁'];
      const res = shuffleChoices(original, 2, thinkRng('shuffle', seed));
      expect([...res.options].sort()).toEqual([...original].sort());
      expect(res.options[res.answer]).toBe('丙');
      expect(res.answer).toBeGreaterThanOrEqual(0);
      expect(res.answer).toBeLessThan(4);
    }
  });

  it('shuffleChoices 对空数组和越界答案有安全兜底', () => {
    expect(shuffleChoices([], 0, thinkRng('empty', 1))).toEqual({ options: [], answer: 0 });
    const odd = shuffleChoices(['a', 'b'], 99, thinkRng('odd', 1));
    expect([...odd.options].sort()).toEqual(['a', 'b']);
    expect(odd.answer).toBeGreaterThanOrEqual(0);
    expect(odd.answer).toBeLessThan(2);
  });

  it('buildChoices 生成指定数量、去重且包含正确答案的选项', () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const res = buildChoices('小鸟', ['小鸟', '蘑菇', '松鼠', '小鸟', '蘑菇', '白兔'], 4, thinkRng('choice', seed));
      expect(res.options).toHaveLength(4);
      expect(new Set(res.options).size).toBe(4);
      expect(res.options[res.answer]).toBe('小鸟');
      expect(res.options.filter((x) => x === '小鸟')).toHaveLength(1);
    }
  });

  it('buildChoices 处理单选项、池子不足和自身重复的情况', () => {
    expect(buildChoices('甲', ['甲', '乙'], 1, thinkRng('one', 1))).toEqual({ options: ['甲'], answer: 0 });
    const short = buildChoices('甲', ['甲', '乙', '乙'], 4, thinkRng('short', 1));
    expect([...short.options].sort((a, b) => a.localeCompare(b, 'zh'))).toEqual(['甲', '乙']);
    expect(short.options[short.answer]).toBe('甲');
    const solo = buildChoices('甲', ['甲', '甲'], 4, thinkRng('solo', 1));
    expect(solo).toEqual({ options: ['甲'], answer: 0 });
  });

  it('cluePoints 按连击倍率、提示次数与答错次数计分', () => {
    expect(cluePoints()).toBe(100);
    expect(cluePoints({ base: 100, streak: 1 })).toBe(100);
    expect(cluePoints({ base: 100, streak: 2 })).toBe(120);
    expect(cluePoints({ base: 100, streak: 3 })).toBe(140);
    expect(cluePoints({ base: 100, streak: 99 })).toBe(300);
    expect(cluePoints({ base: 100, hintsUsed: 1 })).toBe(75);
    expect(cluePoints({ base: 100, hintsUsed: 2 })).toBe(50);
    expect(cluePoints({ base: 100, wrong: 1 })).toBe(80);
  });

  it('cluePoints 组合扣减并保底不低于 minFactor', () => {
    expect(cluePoints({ base: 100, hintsUsed: 1, wrong: 1 })).toBe(55);
    expect(cluePoints({ base: 100, hintsUsed: 2, wrong: 3 })).toBe(20);
    expect(cluePoints({ base: 100, hintsUsed: 2, wrong: 3, minFactor: 0.4 })).toBe(40);
    expect(cluePoints({ base: 10, streak: 2, step: 0.1, cap: 2 })).toBe(11);
    expect(cluePoints({ base: 0, streak: 5 })).toBe(0);
  });

  it('hintsRemaining / canUseHint 处理边界与非法输入', () => {
    expect(hintsRemaining(0, 2)).toBe(2);
    expect(hintsRemaining(1, 2)).toBe(1);
    expect(hintsRemaining(3, 2)).toBe(0);
    expect(hintsRemaining(Number.NaN, 2)).toBe(2);
    expect(canUseHint(1, 2)).toBe(true);
    expect(canUseHint(2, 2)).toBe(false);
    expect(canUseHint(0, 0)).toBe(false);
  });

  it('gradeStars 按 90% / 70% 门槛给 0–3 星', () => {
    expect(gradeStars(10, 10)).toBe(3);
    expect(gradeStars(9, 10)).toBe(3);
    expect(gradeStars(8, 10)).toBe(2);
    expect(gradeStars(7, 10)).toBe(2);
    expect(gradeStars(6, 10)).toBe(1);
    expect(gradeStars(1, 10)).toBe(1);
    expect(gradeStars(0, 10)).toBe(0);
    expect(gradeStars(0, 0)).toBe(0);
    expect(gradeStars(-1, 10)).toBe(0);
  });
});