import { describe, expect, it } from 'vitest';
import { computeFrameBox, frameBoxContains, frameBoxToPixels } from '@games3d/render';

describe('computeFrameBox', () => {
  it('fills the viewport when no safe area is given', () => {
    const box = computeFrameBox({ width: 800, height: 450 });
    expect(box).toMatchObject({ x: 0, y: 0, width: 800, height: 450, cx: 400, cy: 225, portrait: false });
    expect(box.aspect).toBeCloseTo(800 / 450, 8);
    expect(box.designAspect).toBeNull();
  });

  it('shrinks the box by safe area insets and recenters it', () => {
    const box = computeFrameBox({ width: 400, height: 800, safe: { top: 44, bottom: 34, left: 10, right: 10 } });
    expect(box).toMatchObject({ x: 10, y: 44, width: 380, height: 722, cx: 200, cy: 405, portrait: true });
    expect(box.safe).toEqual({ top: 44, right: 10, bottom: 34, left: 10 });
  });

  it('clamps negative and non-finite safe insets to zero', () => {
    const box = computeFrameBox({ width: 300, height: 200, safe: { top: -8, left: Number.NaN, right: undefined, bottom: 0 } });
    expect(box.safe).toEqual({ top: 0, right: 0, bottom: 0, left: 0 });
    expect(box.width).toBe(300);
    expect(box.height).toBe(200);
  });

  it('compresses oversized safe areas so the inner box stays at least 1px', () => {
    const box = computeFrameBox({ width: 100, height: 100, safe: { left: 80, right: 80, top: 70, bottom: 70 } });
    expect(box.width).toBeCloseTo(1, 6);
    expect(box.height).toBeCloseTo(1, 6);
    expect(box.x + box.width).toBeLessThanOrEqual(100);
    expect(box.y + box.height).toBeLessThanOrEqual(100);
  });

  it('guards against zero / invalid viewport sizes', () => {
    expect(computeFrameBox({ width: 0, height: -10 }).width).toBe(1);
    expect(computeFrameBox({ width: 0, height: -10 }).height).toBe(1);
    expect(computeFrameBox({ width: Number.NaN, height: Number.POSITIVE_INFINITY }).width).toBe(1);
  });

  it('reports portrait for square and tall boxes', () => {
    expect(computeFrameBox({ width: 500, height: 500 }).portrait).toBe(true);
    expect(computeFrameBox({ width: 700, height: 500 }).portrait).toBe(false);
  });

  it('maps normalized coordinates and tests containment', () => {
    const box = computeFrameBox({ width: 200, height: 100, safe: { left: 20, top: 10, right: 20, bottom: 10 } });
    expect(frameBoxToPixels(box, 0, 0)).toEqual([20, 10]);
    expect(frameBoxToPixels(box, 0.5, 0.5)).toEqual([100, 50]);
    expect(frameBoxContains(box, 20, 10)).toBe(true);
    expect(frameBoxContains(box, 19, 10)).toBe(false);
    expect(frameBoxContains(box, 180, 90)).toBe(true);
    expect(frameBoxContains(box, 181, 90)).toBe(false);
  });

  it('keeps the design aspect as metadata without cropping', () => {
    const box = computeFrameBox({ width: 800, height: 600, designAspect: 16 / 9 });
    expect(box.designAspect).toBeCloseTo(16 / 9, 8);
    expect(box.width).toBe(800);
    expect(box.height).toBe(600);
  });
});