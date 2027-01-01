/**
 * @games/think — 猜谜 / 问答 / 亲子认知模板共用底座（零运行时依赖）。
 *
 * 这一层只放「出题与计分」的纯逻辑，不碰 DOM、不绑具体题库：
 *  - thinkRng / pickRoundQuestions：按 seed 稳定抽题，同一 seed 得到同一套题；
 *  - shuffleChoices / buildChoices：选项乱序但答案下标精确跟随，干扰项去重且不重复正确答案；
 *  - cluePoints：答对得分 = 基础分 × 连击倍率 ×（提示 / 答错扣减，保底不低于 minFactor）；
 *  - gradeStars：按正确率给 0–3 星（≥90% 三星、≥70% 两星、答对至少一题一星）。
 *
 * 使用方：kernel-quiz-media、kernel-gadget-brain、kernel-kids-literacy、kernel-kids-puzzle。
 */
import { accuracy, comboMultiplier, createRng, hashSeed, shuffle, type Rng } from '@games/drill';

export type { Rng };

/** 由「用途标签 + 数值 seed」派生独立 RNG，避免多个子序列互相影响。 */
export function thinkRng(label: string, seed: number): Rng {
  return createRng(hashSeed(`${label}:${seed}`));
}

/**
 * 从题库里无放回抽 count 道题（先整池洗牌再截取）。
 * count 会被夹到 [0, pool.length]；空池返回空数组。
 */
export function pickRoundQuestions<T>(pool: readonly T[], count: number, rng: Rng): T[] {
  if (pool.length === 0) return [];
  const total = Math.max(0, Math.min(pool.length, Math.floor(Number.isFinite(count) ? count : 0)));
  if (total === 0) return [];
  return shuffle(pool, rng).slice(0, total);
}

export interface ShuffledChoices {
  options: string[];
  /** 正确答案在乱序后 options 里的下标。 */
  answer: number;
}

/** 把一组选项按 rng 洗牌，并精确追踪正确答案的新下标。 */
export function shuffleChoices(options: readonly string[], answer: number, rng: Rng): ShuffledChoices {
  if (options.length === 0) return { options: [], answer: 0 };
  const safeAnswer = Number.isInteger(answer) && answer >= 0 && answer < options.length ? answer : 0;
  const marked = options.map((text, index) => ({ text, correct: index === safeAnswer }));
  const mixed = shuffle(marked, rng);
  return {
    options: mixed.map((item) => item.text),
    answer: mixed.findIndex((item) => item.correct),
  };
}

/**
 * 用同池里的其它条目给正确答案凑一组干扰项，再整体乱序。
 *  - 干扰项自动去重，且绝不会等于正确答案；
 *  - count ≤ 1 或池里没有其它条目时只返回正确答案；
 *  - 池子不够时返回「答案 + 全部可用干扰项」，不重复凑数。
 */
export function buildChoices(correct: string, pool: readonly string[], count: number, rng: Rng): ShuffledChoices {
  const target = Math.max(1, Math.floor(Number.isFinite(count) ? count : 1));
  if (target === 1) return { options: [correct], answer: 0 };
  const seen = new Set<string>([correct]);
  const distractors: string[] = [];
  for (const item of shuffle(pool, rng)) {
    if (distractors.length >= target - 1) break;
    if (seen.has(item)) continue;
    seen.add(item);
    distractors.push(item);
  }
  return shuffleChoices([correct, ...distractors], 0, rng);
}

export interface ClueScoreOptions {
  /** 基础分，默认 100。 */
  base?: number;
  /** 含本次答对在内的连续答对次数：1 → ×1，之后每多一次 +step，封顶 cap。 */
  streak?: number;
  /** 本题已用的提示次数，每次扣 hintPenalty。 */
  hintsUsed?: number;
  /** 本题已答错的次数，每次扣 wrongPenalty。 */
  wrong?: number;
  /** 连击每多一次增加的倍率，默认 0.2。 */
  step?: number;
  /** 连击倍率上限，默认 3。 */
  cap?: number;
  /** 每次提示的扣减比例，默认 0.25。 */
  hintPenalty?: number;
  /** 每次答错的扣减比例，默认 0.2。 */
  wrongPenalty?: number;
  /** 扣减后的最低得分比例，默认 0.2，防止无限扣到 0。 */
  minFactor?: number;
}

/**
 * 线索题单题得分：基础分 × 连击倍率 × 扣减系数（四舍五入）。
 * 例：base 100、streak 1、无提示无答错 → 100；连对第 2 题 → 120；
 * 用 1 次提示 → 75；答错 1 次再用 1 次提示 → 55。
 */
export function cluePoints(opts: ClueScoreOptions = {}): number {
  const base = Math.max(0, Number.isFinite(opts.base ?? 100) ? (opts.base ?? 100) : 100);
  const streak = Math.max(1, Math.floor(Number.isFinite(opts.streak ?? 1) ? (opts.streak ?? 1) : 1));
  const hintsUsed = Math.max(0, Math.floor(Number.isFinite(opts.hintsUsed ?? 0) ? (opts.hintsUsed ?? 0) : 0));
  const wrong = Math.max(0, Math.floor(Number.isFinite(opts.wrong ?? 0) ? (opts.wrong ?? 0) : 0));
  const hintPenalty = Math.max(0, opts.hintPenalty ?? 0.25);
  const wrongPenalty = Math.max(0, opts.wrongPenalty ?? 0.2);
  const minFactor = Math.min(1, Math.max(0, opts.minFactor ?? 0.2));
  const factor = Math.max(minFactor, 1 - hintsUsed * hintPenalty - wrong * wrongPenalty);
  const mult = comboMultiplier(streak, { step: opts.step ?? 0.2, cap: opts.cap ?? 3 });
  return Math.max(0, Math.round(base * mult * factor));
}

/** 剩余可用提示数（不会小于 0）。 */
export function hintsRemaining(hintsUsed: number, maxHints = 2): number {
  const used = Math.max(0, Math.floor(Number.isFinite(hintsUsed) ? hintsUsed : 0));
  const max = Math.max(0, Math.floor(Number.isFinite(maxHints) ? maxHints : 0));
  return Math.max(0, max - used);
}

/** 是否还能继续用提示。 */
export function canUseHint(hintsUsed: number, maxHints = 2): boolean {
  return hintsRemaining(hintsUsed, maxHints) > 0;
}

/** 按正确率换算 0–3 星：≥90% 三星，≥70% 两星，答对至少一题一星，全错零星。 */
export function gradeStars(correct: number, total: number): 0 | 1 | 2 | 3 {
  if (total <= 0) return 0;
  const ratio = accuracy(correct, total);
  if (ratio >= 0.9) return 3;
  if (ratio >= 0.7) return 2;
  if (ratio > 0) return 1;
  return 0;
}