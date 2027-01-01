import { describe, expect, it } from 'vitest';
import type { BufferAttribute } from 'three';
import { CameraShake, FxLayer3D } from '@games3d/render';

function positions(fx: FxLayer3D): Float32Array {
  return ((fx.points.geometry.getAttribute('position') as BufferAttribute).array as Float32Array);
}

describe('FxLayer3D', () => {
  it('emits particles and tracks active count', () => {
    const fx = new FxLayer3D(16);
    expect(fx.capacity).toBe(16);
    expect(fx.activeCount).toBe(0);
    expect(fx.emit({ position: [0, 1, 0], count: 5, lifeMs: 500 })).toBe(5);
    expect(fx.activeCount).toBe(5);
    const p = positions(fx);
    expect(p[1]).toBe(1); // first particle at emit position
  });

  it('is deterministic for the same capacity and emit options', () => {
    const a = new FxLayer3D(8);
    const b = new FxLayer3D(8);
    const opts = { position: [1, 2, 3] as const, count: 6, speed: 4, lifeMs: 400, color: 0xff8800 };
    a.emit(opts);
    b.emit(opts);
    expect(Array.from(positions(a))).toEqual(Array.from(positions(b)));
  });

  it('integrates velocity, gravity and expires particles', () => {
    const fx = new FxLayer3D(1);
    fx.emit({ position: [0, 0, 0], count: 1, speed: 0, gravity: -10, lifeMs: 100 });
    fx.update(50);
    expect(fx.activeCount).toBe(1);
    const yAfter = positions(fx)[1] as number;
    expect(yAfter).toBeLessThan(0); // gravity pulled it down
    fx.update(100);
    expect(fx.activeCount).toBe(0);
    expect(positions(fx)[1]).toBe(-9999);
  });

  it('recycles slots when emitting more than capacity', () => {
    const fx = new FxLayer3D(4);
    fx.emit({ position: [0, 0, 0], count: 4, lifeMs: 1000 });
    fx.emit({ position: [9, 9, 9], count: 2, lifeMs: 1000 });
    expect(fx.activeCount).toBe(4);
    const p = positions(fx);
    const xs = [p[0], p[3], p[6], p[9]];
    expect(xs.filter((x) => x === 9)).toHaveLength(2);
  });

  it('clamps maximum particles to quality limit and kills particles beyond it', () => {
    const fx = new FxLayer3D(10);
    fx.emit({ position: [0, 0, 0], count: 8, lifeMs: 1000 });
    fx.setMaxParticles(4);
    expect(fx.maxParticles).toBe(4);
    expect(fx.activeCount).toBe(4);
    expect(fx.points.geometry.drawRange.count).toBe(4);
    fx.emit({ position: [0, 0, 0], count: 10, lifeMs: 1000 });
    expect(fx.activeCount).toBe(4);
    fx.setMaxParticles(999);
    expect(fx.maxParticles).toBe(10);
    fx.setMaxParticles(0);
    expect(fx.maxParticles).toBe(1);
  });

  it('ignores non-positive updates and stops emitting after dispose', () => {
    const fx = new FxLayer3D(4);
    fx.emit({ position: [0, 0, 0], count: 2, lifeMs: 100 });
    fx.update(0);
    fx.update(-10);
    expect(fx.activeCount).toBe(2);
    fx.dispose();
    expect(fx.activeCount).toBe(0);
    expect(fx.emit({ position: [0, 0, 0] })).toBe(0);
    fx.update(16);
    expect(fx.activeCount).toBe(0); // stays cleared after dispose
  });

  it('rejects invalid capacity', () => {
    expect(() => new FxLayer3D(0)).toThrow(RangeError);
    expect(() => new FxLayer3D(1.5)).toThrow(RangeError);
  });
});

describe('CameraShake', () => {
  it('returns zero when there is no trauma', () => {
    const shake = new CameraShake();
    expect(shake.update(16)).toEqual([0, 0, 0]);
    expect(shake.level).toBe(0);
  });

  it('decays to zero over time and caps trauma at 1', () => {
    const shake = new CameraShake({ maxOffset: 0.5, decayPerSecond: 2 });
    shake.add(0.8);
    shake.add(0.8);
    expect(shake.level).toBe(1);
    const offset = shake.update(100);
    expect(Math.abs(offset[0])).toBeLessThanOrEqual(0.5);
    expect(Math.abs(offset[1])).toBeLessThanOrEqual(0.5);
    expect(offset.some((v) => v !== 0)).toBe(true);
    shake.update(600);
    expect(shake.level).toBe(0);
    expect(shake.update(16)).toEqual([0, 0, 0]);
  });

  it('never shakes under reduced motion', () => {
    const shake = new CameraShake();
    shake.add(1, true);
    expect(shake.level).toBe(0);
    shake.add(1);
    expect(shake.update(16, true)).toEqual([0, 0, 0]);
    expect(shake.level).toBe(0);
  });

  it('is deterministic for the same sequence', () => {
    const a = new CameraShake();
    const b = new CameraShake();
    a.add(0.6);
    b.add(0.6);
    expect(a.update(50)).toEqual(b.update(50));
    expect(a.update(50)).toEqual(b.update(50));
  });
});