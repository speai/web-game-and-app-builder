import { describe, expect, it } from 'vitest';
import {
  CAMERA_RIG_KEYS,
  DEFAULT_RIGS,
  computeCameraPose,
  type CameraPose,
} from '@games3d/render';

describe('camera rigs', () => {
  it('provides default rigs for all 5 camera kinds', () => {
    expect(CAMERA_RIG_KEYS).toEqual(['follow', 'topdown', 'orbit', 'lane', 'firstperson']);
    expect(Object.keys(DEFAULT_RIGS).sort()).toEqual([...CAMERA_RIG_KEYS].sort());
    for (const key of CAMERA_RIG_KEYS) expect(DEFAULT_RIGS[key].kind).toBe(key);
  });

  it('follow cam offsets behind the subject and looks ahead', () => {
    const pose = computeCameraPose({ kind: 'follow' }, { position: [2, 0, 3], forward: [0, 0, -1] });
    expect(pose.position).toEqual([2, 3.2, 9.5]);
    expect(pose.target).toEqual([2, 1.2, 0]);
    expect(pose.fov).toBe(60);
  });

  it('normalizes non-unit forward and accepts custom offsets', () => {
    const pose = computeCameraPose(
      { kind: 'follow', offset: [0, 2, 4], lookAhead: 5, height: 0.5, fov: 70 },
      { position: [0, 1, 0], forward: [3, 0, -4] },
    );
    expect(pose.position).toEqual([0, 3, 4]);
    expect(pose.target[0]).toBeCloseTo(3, 8);
    expect(pose.target[1]).toBeCloseTo(1.5, 8);
    expect(pose.target[2]).toBeCloseTo(-4, 8); // forward (3,0,-4) normalized -> (0.6,0,-0.8) * 5
    expect(pose.fov).toBe(70);
  });

  it('falls back to -Z forward when forward is the zero vector', () => {
    const pose = computeCameraPose({ kind: 'follow' }, { position: [0, 0, 0], forward: [0, 0, 0] });
    expect(pose.target).toEqual([0, 1.2, -3]);
  });

  it('topdown cam sits above and behind the subject', () => {
    const pose = computeCameraPose({ kind: 'topdown' }, { position: [5, 1, -2] });
    expect(pose.position).toEqual([5, 15, 5]);
    expect(pose.target).toEqual([5, 1, -2]);
    expect(pose.fov).toBe(45);
  });

  it('orbit cam uses spherical coordinates around the target', () => {
    const pose = computeCameraPose(
      { kind: 'orbit', distance: 10, yaw: Math.PI / 2, pitch: 0 },
      { position: [1, 2, 3] },
    );
    expect(pose.position[0]).toBeCloseTo(11, 8);
    expect(pose.position[1]).toBeCloseTo(2, 8);
    expect(pose.position[2]).toBeCloseTo(3, 8);
    expect(pose.target).toEqual([1, 2, 3]);
  });

  it('orbit cam prefers rig yaw/pitch over subject yaw/pitch', () => {
    const fromSubject = computeCameraPose({ kind: 'orbit', distance: 5, pitch: 0.3 }, { position: [0, 0, 0], yaw: 0 });
    const fromRig = computeCameraPose(
      { kind: 'orbit', distance: 5, pitch: 0.3, yaw: Math.PI / 2 },
      { position: [0, 0, 0], yaw: 0 },
    );
    expect(fromSubject.position[0]).toBeCloseTo(0, 8);
    expect(fromRig.position[0]).toBeCloseTo(Math.cos(0.3) * 5, 8);
    expect(fromSubject.position[2]).toBeCloseTo(Math.cos(0.3) * 5, 8);
  });

  it('lane cam keeps a fixed chase offset and looks straight down the lane', () => {
    const pose = computeCameraPose({ kind: 'lane' }, { position: [1, 0, 10], forward: [0, 0, -1] });
    expect(pose.position).toEqual([1, 2.4, 15.5]);
    expect(pose.target).toEqual([1, 0.9, 6]);
    expect(pose.fov).toBe(55);
  });

  it('first person cam respects eye height, yaw and pitch', () => {
    const straight = computeCameraPose({ kind: 'firstperson' }, { position: [0, 0, 0], yaw: 0, pitch: 0 });
    expect(straight.position).toEqual([0, 1.6, 0]);
    expect(straight.target[0]).toBeCloseTo(0, 8);
    expect(straight.target[1]).toBeCloseTo(1.6, 8);
    expect(straight.target[2]).toBeCloseTo(-1, 8);
    expect(straight.fov).toBe(75);

    const turned = computeCameraPose({ kind: 'firstperson', eyeHeight: 2 }, { position: [1, 1, 1], yaw: Math.PI / 2, pitch: 0.5 });
    expect(turned.position).toEqual([1, 3, 1]);
    expect(turned.target[0]).toBeCloseTo(1 + Math.cos(0.5), 8);
    expect(turned.target[1]).toBeCloseTo(3 + Math.sin(0.5), 8);
    expect(turned.target[2]).toBeCloseTo(1, 8);
  });

  it('applies damping only when a previous pose and positive dt exist', () => {
    const rig = { kind: 'follow' as const, damping: 10 };
    const subject = { position: [10, 0, 0] as const };
    const prev: CameraPose = { position: [0, 3.2, 6.5], target: [0, 1.2, 0], fov: 60, up: [0, 1, 0] };
    const smoothed = computeCameraPose(rig, subject, 16, prev);
    expect(smoothed.position[0]).toBeGreaterThan(0);
    expect(smoothed.position[0]).toBeLessThan(10);
    expect(smoothed.target[0]).toBeGreaterThan(0);
    expect(smoothed.target[0]).toBeLessThan(10);
    const snapped = computeCameraPose(rig, subject, 0, prev);
    expect(snapped.position).toEqual([10, 3.2, 6.5]);
    const noPrevious = computeCameraPose(rig, subject, 16, undefined);
    expect(noPrevious.position).toEqual([10, 3.2, 6.5]);
  });

  it('throws for an unknown rig kind', () => {
    expect(() => computeCameraPose({ kind: 'dolly' as never }, { position: [0, 0, 0] })).toThrow(RangeError);
  });
});