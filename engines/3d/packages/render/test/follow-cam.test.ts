import { describe, expect, it } from 'vitest';
import { FollowCam, isNarrowAspect } from '../src/follow-cam.js';

describe('FollowCam (0.11.0)', () => {
  it('reset / snap：镜头聚焦 = 角色 y - anchorY（默认 2.35m）', () => {
    const cam = new FollowCam();
    cam.reset(5);
    expect(cam.snapshot().focusY).toBeCloseTo(5 - 2.35, 5);
    cam.snap(10);
    expect(cam.snapshot().focusY).toBeCloseTo(7.65, 5);
    expect(cam.snapshot().highestY).toBe(10);
  });

  it('只追历史最高点：角色下落时镜头不跟着下坠', () => {
    const cam = new FollowCam();
    cam.reset(3);
    for (let i = 0; i < 120; i += 1) cam.update(3 + i * 0.05, 1000 / 60);
    // 角色停在 8.95 处再推进 90 帧，让镜头收敛到目标
    for (let i = 0; i < 90; i += 1) cam.update(3 + 119 * 0.05, 1000 / 60);
    const up = cam.snapshot();
    expect(up.focusY).toBeGreaterThan(3 - 2.35 + 0.5);
    for (let i = 0; i < 120; i += 1) cam.update(1, 1000 / 60);
    const down = cam.snapshot();
    expect(down.focusY).toBeCloseTo(up.focusY, 5);
    expect(down.focusY).toBeGreaterThan(1 - 2.35);
    expect(down.climbing).toBe(false);
  });

  it('高速上升防抖：单帧推进不超过 maxSpeed*dt，且最终追上目标', () => {
    const cam = new FollowCam({ maxSpeed: 10, dampingUp: 8 });
    cam.reset(0);
    const p0 = cam.update(40, 1000 / 60);
    expect(p0.focusY - (0 - 2.35)).toBeLessThanOrEqual(10 / 60 + 1e-6);
    expect(p0.climbing).toBe(true);
    for (let i = 0; i < 400; i += 1) cam.update(40, 1000 / 60);
    expect(cam.snapshot().focusY).toBeCloseTo(40 - 2.35 - 0.15, 1);
  });

  it('FOV 自适应：窄屏（0.462）抬升、宽屏（1.6）略收、基准比例保持 baseFov', () => {
    const cam = new FollowCam({ baseFov: 48, narrowFovBoost: 10, wideFovCut: 4 });
    const narrow = cam.setAspect(390 / 844);
    expect(narrow).toBeGreaterThan(55);
    expect(cam.snapshot().narrow).toBe(true);
    expect(isNarrowAspect(390 / 844)).toBe(true);
    const mid = cam.setAspect(0.75);
    expect(mid).toBe(48);
    const wide = cam.setAspect(1.6);
    expect(wide).toBeCloseTo(48 - 4 * ((1.6 - 1.2) / 0.6), 2);
    expect(cam.snapshot().narrow).toBe(false);
  });

  it('震动：addShake 产生偏移并指数衰减；reducedMotion 时立即清零', () => {
    const cam = new FollowCam();
    cam.reset(0);
    cam.addShake(0.1);
    const p = cam.update(0, 1000 / 60);
    expect(Math.hypot(p.shakeX, p.shakeY)).toBeGreaterThan(0.01);
    for (let i = 0; i < 180; i += 1) cam.update(0, 1000 / 60);
    const q = cam.update(0, 1000 / 60);
    expect(q.shakeX).toBe(0);
    expect(q.shakeY).toBe(0);
    cam.addShake(0.2);
    const r = cam.update(0, 1000 / 60, { reducedMotion: true });
    expect(r.shakeX).toBe(0);
    expect(cam.snapshot().shakeAmp).toBe(0);
  });

  it('followDown 模式：角色下落后镜头向下跟随', () => {
    const cam = new FollowCam({ followDown: true, anchorY: 2 });
    cam.reset(10);
    for (let i = 0; i < 240; i += 1) cam.update(2, 1000 / 60);
    expect(cam.snapshot().focusY).toBeLessThan(10 - 2 - 3);
  });
});