// 种子 RNG：mulberry32 + 均匀整数拒绝采样。全部是整数 / IEEE 双精度运算，跨 JS 引擎逐位一致。
// 内核里禁止 Math.random()；随机状态就是 state 里的一个 uint32 数字。

export type RngState = number;

export interface RngStep {
  state: RngState;
  value: number;
}

export function normalizeSeed(seed: number): RngState {
  return (Number.isFinite(seed) ? Math.trunc(seed) : 0) >>> 0;
}

/** 推进一格，返回 [0, 2^32) 的 uint32 与新状态 */
export function nextUint32(state: RngState): RngStep {
  const next = (state + 0x6d2b79f5) >>> 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { state: next, value: (t ^ (t >>> 14)) >>> 0 };
}

/** [0, 1) 浮点 */
export function nextFloat(state: RngState): RngStep {
  const step = nextUint32(state);
  return { state: step.state, value: step.value / 4294967296 };
}

/** [min, max) 浮点 */
export function nextRange(state: RngState, min: number, max: number): RngStep {
  const step = nextFloat(state);
  return { state: step.state, value: min + (max - min) * step.value };
}

/** [0, maxExclusive) 整数；拒绝采样去偏 */
export function nextInt(state: RngState, maxExclusive: number): RngStep {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0 || maxExclusive > 4294967296) {
    throw new RangeError('maxExclusive must be an integer in [1, 2^32]');
  }
  const limit = Math.floor(4294967296 / maxExclusive) * maxExclusive;
  let s = state >>> 0;
  for (;;) {
    const step = nextUint32(s);
    s = step.state;
    if (step.value < limit) {
      return { state: s, value: Math.floor(step.value / (limit / maxExclusive)) };
    }
  }
}

/** 从非空数组里等概率取一项 */
export function pick<T>(state: RngState, items: readonly T[]): { state: RngState; value: T } {
  if (items.length === 0) throw new RangeError('cannot pick from an empty array');
  const step = nextInt(state, items.length);
  return { state: step.state, value: items[step.value] as T };
}

/** Fisher–Yates 洗牌，返回新数组（不改入参） */
export function shuffle<T>(state: RngState, items: readonly T[]): { state: RngState; items: T[] } {
  const out = items.slice();
  let s = state;
  for (let i = out.length - 1; i > 0; i -= 1) {
    const step = nextInt(s, i + 1);
    s = step.state;
    const j = step.value;
    const a = out[i] as T;
    const b = out[j] as T;
    out[i] = b;
    out[j] = a;
  }
  return { state: s, items: out };
}