import { describe, expect, it } from 'vitest';
import {
  DragLookTracker,
  KeyboardInput,
  SwipeDetector,
  VirtualJoystick,
  classifySwipe,
  computeJoystickVector,
  ndcInsideSafeArea,
  screenToNdc,
  type KeyEventLike,
  type KeyTargetLike,
} from '@games3d/input';

describe('joystick', () => {
  it('returns zero inside the deadzone', () => {
    const vec = computeJoystickVector(3, 4, 100, 0.15);
    expect(vec).toEqual({ x: 0, y: 0, magnitude: 0, angle: Math.atan2(4, 3) });
  });

  it('rescales beyond the deadzone up to full magnitude at the rim', () => {
    const mid = computeJoystickVector(50, 0, 100, 0.2);
    expect(mid.magnitude).toBeCloseTo((0.5 - 0.2) / 0.8, 8);
    expect(mid.x).toBeCloseTo(mid.magnitude, 8);
    expect(mid.y).toBe(0);
    const rim = computeJoystickVector(100, 0, 100, 0.2);
    expect(rim.magnitude).toBeCloseTo(1, 8);
    expect(rim.x).toBeCloseTo(1, 8);
  });

  it('clamps vectors dragged beyond the radius onto the unit circle', () => {
    const vec = computeJoystickVector(300, 400, 100, 0);
    expect(vec.magnitude).toBeCloseTo(1, 8);
    expect(vec.x).toBeCloseTo(0.6, 8);
    expect(vec.y).toBeCloseTo(0.8, 8);
    expect(vec.angle).toBeCloseTo(Math.atan2(4, 3), 8);
  });

  it('rejects non-positive radius', () => {
    expect(() => computeJoystickVector(0, 0, 0)).toThrow(RangeError);
  });

  it('tracks a dynamic joystick from the touch-down point and ignores other pointers', () => {
    const stick = new VirtualJoystick({ radius: 60 });
    expect(stick.pointerDown(1, 120, 300)).toBe(true);
    expect(stick.snapshot.originX).toBe(120);
    expect(stick.pointerDown(2, 0, 0)).toBe(false);
    expect(stick.pointerMove(2, 400, 400)).toBe(false);
    expect(stick.pointerMove(1, 180, 300)).toBe(true);
    expect(stick.vector.x).toBeCloseTo(1, 8);
    expect(stick.snapshot.knobX).toBeCloseTo(60, 8);
    expect(stick.pointerUp(1)).toBe(true);
    expect(stick.active).toBe(false);
    expect(stick.vector).toEqual({ x: 0, y: 0, magnitude: 0, angle: 0 });
  });

  it('supports a fixed-center joystick and knob radius clamp', () => {
    const stick = new VirtualJoystick({ radius: 100, centerX: 50, centerY: 50, knobRadius: 40, deadzone: 0 });
    stick.pointerDown(7, 50, 50);
    expect(stick.vector.magnitude).toBe(0);
    stick.pointerMove(7, 500, 50);
    expect(stick.vector.x).toBeCloseTo(1, 8);
    expect(stick.snapshot.knobX).toBeCloseTo(40, 8);
    stick.reset();
    expect(stick.active).toBe(false);
    expect(stick.snapshot.pointerId).toBeNull();
  });
});

describe('gestures', () => {
  it('classifies swipe directions by the dominant axis', () => {
    expect(classifySwipe(30, 2)).toBe('right');
    expect(classifySwipe(-30, 2)).toBe('left');
    expect(classifySwipe(2, 30)).toBe('down');
    expect(classifySwipe(2, -30)).toBe('up');
    expect(classifySwipe(10, 10)).toBeNull();
    expect(classifySwipe(20, 19, 24)).toBeNull();
  });

  it('detects taps', () => {
    const det = new SwipeDetector();
    expect(det.begin(1, 100, 100, 1000)).toBe(true);
    det.move(1, 103, 102);
    const res = det.end(1, 104, 103, 1100);
    expect(res).toMatchObject({ type: 'tap', x: 104, y: 103, durationMs: 100 });
    expect(res.distance).toBeCloseTo(5, 6);
  });

  it('detects swipes and rejects slow or tiny gestures', () => {
    const det = new SwipeDetector();
    det.begin(1, 0, 0, 0);
    expect(det.end(1, -80, 10, 200)).toMatchObject({ type: 'swipe', direction: 'left' });
    det.begin(1, 0, 0, 0);
    expect(det.end(1, 80, 10, 200)).toMatchObject({ type: 'swipe', direction: 'right' });
    det.begin(1, 0, 0, 0);
    expect(det.end(1, 5, 0, 500)).toMatchObject({ type: 'none' }); // long press
    det.begin(1, 0, 0, 0);
    expect(det.end(1, 5, 0, 100)).toMatchObject({ type: 'tap' });
    det.begin(1, 0, 0, 0);
    expect(det.end(1, 15, 0, 100)).toMatchObject({ type: 'none' }); // moved but below swipe threshold
  });

  it('ignores a second pointer and foreign end events', () => {
    const det = new SwipeDetector({ minSwipeDistance: 10 });
    det.begin(1, 0, 0, 0);
    expect(det.begin(2, 5, 5, 0)).toBe(false);
    expect(det.move(2, 100, 100)).toBe(false);
    expect(det.end(2, 100, 0, 100).type).toBe('none');
    expect(det.isTracking).toBe(true);
    det.cancel();
    expect(det.isTracking).toBe(false);
  });

  it('accumulates drag-look radians and consumes them', () => {
    const look = new DragLookTracker(0.005);
    expect(look.addDelta(10, -20)).toEqual({ yaw: -0.05, pitch: 0.1 });
    expect(look.addDelta(10, 0).yaw).toBeCloseTo(-0.05, 8);
    expect(look.consume()).toEqual({ yaw: -0.1, pitch: 0.1 });
    expect(look.consume()).toEqual({ yaw: 0, pitch: 0 });
  });

  it('converts screen coordinates to NDC and checks safe area', () => {
    expect(screenToNdc(0, 0, 800, 600)).toEqual([-1, 1]);
    expect(screenToNdc(800, 600, 800, 600)).toEqual([1, -1]);
    expect(screenToNdc(400, 300, 800, 600)).toEqual([0, -0]);
    // 宽高为 0 时退回 1px 分母，避免 NaN/Infinity
    expect(screenToNdc(10, 10, 0, 0)).toEqual([19, -19]);
    const safe = { left: 0.05, right: 0.95, top: 0.05, bottom: 0.95 };
    expect(ndcInsideSafeArea(0, 0, safe)).toBe(true);
    expect(ndcInsideSafeArea(-0.95, 0.95, safe)).toBe(false);
    expect(ndcInsideSafeArea(0.95, -0.95, safe)).toBe(false);
  });
});

describe('KeyboardInput', () => {
  function setup() {
    const listeners = new Map<string, Set<(e: KeyEventLike) => void>>();
    const target: KeyTargetLike = {
      addEventListener: (type, listener) => { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type)?.add(listener); },
      removeEventListener: (type, listener) => { listeners.get(type)?.delete(listener); },
    };
    const fire = (type: string, event: KeyEventLike) => { for (const l of listeners.get(type) ?? []) l(event); };
    return { listeners, target, fire };
  }

  it('maps keys to actions and normalizes diagonal axis', () => {
    const { target, fire } = setup();
    const input = new KeyboardInput({ target });
    fire('keydown', { code: 'KeyD' });
    fire('keydown', { code: 'ArrowUp' });
    expect(input.isDown('right')).toBe(true);
    expect(input.isDown('up')).toBe(true);
    const axis = input.axis();
    expect(axis.x).toBeCloseTo(Math.SQRT1_2, 8);
    expect(axis.y).toBeCloseTo(-Math.SQRT1_2, 8);
    fire('keyup', { code: 'KeyD' });
    expect(input.axis()).toEqual({ x: 0, y: -1 });
    input.dispose();
  });

  it('tracks edge presses once and ignores key repeat', () => {
    const { target, fire } = setup();
    const input = new KeyboardInput({ target });
    fire('keydown', { code: 'Space' });
    fire('keydown', { code: 'Space', repeat: true });
    expect(input.wasPressed('primary')).toBe(true);
    expect(input.consumePressed()).toEqual(['primary']);
    expect(input.consumePressed()).toEqual([]);
    fire('keydown', { code: 'Space', repeat: true });
    expect(input.wasPressed('primary')).toBe(false);
    expect(input.isDown('primary')).toBe(true);
  });

  it('prevents default on mapped keys and clears on blur', () => {
    const { target, fire } = setup();
    let prevented = 0;
    const input = new KeyboardInput({ target });
    fire('keydown', { code: 'ArrowLeft', preventDefault: () => { prevented += 1; } });
    fire('keydown', { code: 'KeyZ', preventDefault: () => { prevented += 1; } });
    expect(prevented).toBe(1);
    expect(input.isDown('left')).toBe(true);
    fire('blur', { code: '' });
    expect(input.isDown('left')).toBe(false);
    input.dispose();
  });

  it('supports custom mappings and not preventing default', () => {
    const { target, fire } = setup();
    let prevented = 0;
    const input = new KeyboardInput({ target, map: { KeyJ: 'primary' }, preventDefault: false });
    fire('keydown', { code: 'KeyJ', preventDefault: () => { prevented += 1; } });
    expect(input.isDown('primary')).toBe(true);
    expect(prevented).toBe(0);
    input.dispose();
  });
});