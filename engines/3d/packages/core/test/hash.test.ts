import { describe, expect, it } from 'vitest';
import { canonicalStringify, fnv1a32, hashState, quantizeNumber } from '../src/index';

describe('hash & canonical state', () => {
  it('fnv1a32 matches known FNV-1a 32 test vectors', () => {
    expect(fnv1a32('')).toBe(0x811c9dc5);
    expect(fnv1a32('a')).toBe(0xe40c292c);
    expect(fnv1a32('foobar')).toBe(0xbf9cf968);
  });

  it('quantizeNumber rounds to digits and normalizes -0', () => {
    expect(quantizeNumber(1.23456, 3)).toBe(1.235);
    expect(quantizeNumber(1.0004, 3)).toBe(1);
    expect(quantizeNumber(1.0006, 3)).toBe(1.001);
    expect(Object.is(quantizeNumber(-0.0001, 3), 0)).toBe(true);
    expect(quantizeNumber(Infinity)).toBe(Infinity);
  });

  it('canonicalStringify is key-order independent', () => {
    const a = { b: 2, a: 1, nested: { y: true, x: [1, 2, 3] } };
    const b = { nested: { x: [1, 2, 3], y: true }, a: 1, b: 2 };
    expect(canonicalStringify(a)).toBe(canonicalStringify(b));
    expect(canonicalStringify(a)).toBe('{"a":1,"b":2,"nested":{"x":[1,2,3],"y":true}}');
  });

  it('canonicalStringify omits undefined object fields and nulls undefined array slots', () => {
    expect(canonicalStringify({ a: 1, b: undefined })).toBe('{"a":1}');
    expect(canonicalStringify([1, undefined, 2])).toBe('[1,null,2]');
    expect(canonicalStringify(undefined)).toBe('null');
    expect(canonicalStringify(null)).toBe('null');
  });

  it('canonicalStringify quantizes floats when digits is set', () => {
    const s1 = canonicalStringify({ x: 1.0004, y: 2.00049 }, { digits: 3 });
    const s2 = canonicalStringify({ x: 1.0001, y: 2.00001 }, { digits: 3 });
    expect(s1).toBe(s2);
    const s3 = canonicalStringify({ x: 1.002, y: 2.00001 }, { digits: 3 });
    expect(s3).not.toBe(s1);
  });

  it('canonicalStringify encodes non-finite numbers stably', () => {
    expect(canonicalStringify(Number.NaN)).toBe('"NaN"');
    expect(canonicalStringify(Infinity)).toBe('"Infinity"');
    expect(canonicalStringify(-Infinity)).toBe('"-Infinity"');
  });

  it('canonicalStringify rejects circular structures and unsupported types', () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    expect(() => canonicalStringify(cyclic)).toThrow(TypeError);
    expect(() => canonicalStringify(() => 1)).toThrow(TypeError);
    expect(() => canonicalStringify(10n)).toThrow(TypeError);
    expect(() => canonicalStringify(Symbol('s'))).toThrow(TypeError);
  });

  it('hashState ignores key order and sub-quantum float noise', () => {
    const a = { x: 1.0004, list: [{ b: 2, a: 1 }] };
    const b = { list: [{ a: 1, b: 2 }], x: 1.0001 };
    expect(hashState(a)).toBe(hashState(b));
    expect(hashState(a)).toMatch(/^[0-9a-f]{8}$/);
    expect(hashState({ x: 1.01 })).not.toBe(hashState({ x: 1.0 }));
  });
});