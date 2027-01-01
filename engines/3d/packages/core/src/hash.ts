// 状态哈希：canonicalStringify 对对象键排序、对浮点量化（默认 1e-3）后再做 FNV-1a 32。

export function fnv1a32(input: string, seed = 0x811c9dc5): number {
  let h = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** 量化到 digits 位小数；-0 归一为 0；非有限数原样返回 */
export function quantizeNumber(value: number, digits = 3): number {
  if (!Number.isFinite(value)) return value;
  const factor = 10 ** digits;
  const q = Math.round(value * factor) / factor;
  return Object.is(q, -0) ? 0 : q;
}

export interface CanonicalOptions {
  /** 浮点量化位数；null 表示不量化（默认 null） */
  digits?: number | null;
}

/**
 * 确定性序列化（用于 checksum，不用于存储）：
 * - 对象键排序；对象里 undefined 字段省略；数组里 undefined 变 null
 * - 浮点按 digits 量化；非有限数编码为字符串；-0 归一为 0
 * - 不支持 function / symbol / bigint / 循环引用（抛 TypeError）
 */
export function canonicalStringify(value: unknown, options: CanonicalOptions = {}): string {
  const digits = options.digits ?? null;
  const stack = new Set<object>();

  const encode = (v: unknown): string => {
    if (v === null) return 'null';
    if (v === undefined) return 'null';
    switch (typeof v) {
      case 'number': {
        if (!Number.isFinite(v)) return JSON.stringify(String(v));
        const n = digits === null ? v : quantizeNumber(v, digits);
        return JSON.stringify(Object.is(n, -0) ? 0 : n);
      }
      case 'string':
        return JSON.stringify(v);
      case 'boolean':
        return v ? 'true' : 'false';
      case 'bigint':
      case 'function':
      case 'symbol':
        throw new TypeError(`canonicalStringify does not support ${typeof v}`);
      case 'object': {
        if (stack.has(v)) throw new TypeError('canonicalStringify does not support circular structures');
        stack.add(v);
        try {
          if (Array.isArray(v)) {
            const parts: string[] = [];
            for (let i = 0; i < v.length; i += 1) {
              parts.push(encode(v[i]));
            }
            return `[${parts.join(',')}]`;
          }
          const obj = v as Record<string, unknown>;
          const keys = Object.keys(obj)
            .filter((k) => obj[k] !== undefined)
            .sort();
          const parts: string[] = [];
          for (const k of keys) {
            parts.push(`${JSON.stringify(k)}:${encode(obj[k])}`);
          }
          return `{${parts.join(',')}}`;
        } finally {
          stack.delete(v);
        }
      }
      default:
        throw new TypeError('unreachable');
    }
  };

  return encode(value);
}

/** 状态哈希：8 位十六进制 */
export function hashState(value: unknown, digits = 3): string {
  return fnv1a32(canonicalStringify(value, { digits })).toString(16).padStart(8, '0');
}