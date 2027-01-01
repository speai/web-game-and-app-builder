import { describe, expect, it } from 'vitest';
import {
  LAUNCH_PITCH,
  guideArc,
  launchVelocity,
  stepShotBall,
  type BallBody,
  type ShotWorld,
} from '../src/index.js';

function world(hoopX = 0): ShotWorld {
  return {
    gravity: -12,
    ballRadius: 0.17,
    rimRadius: 0.48,
    rimTube: 0.04,
    hoopX,
    hoopY: 3.05,
    hoopZ: -6.0,
    boardZ: -6.62,
    boardHalfWidth: 0.95,
    boardBottomY: 2.86,
    boardTopY: 4.08,
    floorY: 0,
    floorRestitution: 0.56,
    rimRestitution: 0.52,
    boardRestitution: 0.55,
  };
}

function ball(px: number, py: number, pz: number, vx = 0, vy = 0, vz = 0): BallBody {
  return { x: px, y: py, z: pz, vx, vy, vz, touchedRim: false, touchedBoard: false };
}

describe('ballistics · launchVelocity', () => {
  it('力度 0 / 1 对应速度下限 / 上限，越界会被钳制', () => {
    expect(launchVelocity(0, 0).speed).toBeCloseTo(5.2, 6);
    expect(launchVelocity(0, 1).speed).toBeCloseTo(12.8, 6);
    expect(launchVelocity(0, -3).speed).toBeCloseTo(5.2, 6);
    expect(launchVelocity(0, 4).speed).toBeCloseTo(12.8, 6);
  });

  it('yaw=0 朝 -Z，正 yaw 偏 +X；仰角固定，速度向量模长等于 speed', () => {
    const v0 = launchVelocity(0, 0.5);
    expect(Math.abs(v0.vx)).toBeLessThan(1e-9);
    expect(v0.vz).toBeLessThan(0);
    expect(v0.vy).toBeGreaterThan(0);
    expect(Math.hypot(v0.vx, v0.vy, v0.vz)).toBeCloseTo(v0.speed, 6);
    expect(Math.atan2(v0.vy, Math.hypot(v0.vx, v0.vz))).toBeCloseTo(LAUNCH_PITCH, 6);
    const vL = launchVelocity(-0.3, 0.5);
    const vR = launchVelocity(0.3, 0.5);
    expect(vL.vx).toBeLessThan(0);
    expect(vR.vx).toBeGreaterThan(0);
    expect(Math.abs(vL.vx + vR.vx)).toBeLessThan(1e-9);
  });
});

describe('ballistics · stepShotBall 基础物理', () => {
  it('自由落体落地反弹：球心不低于 floorY + r，且报告 floorHit', () => {
    const b = ball(0, 1.2, 3.0);
    const w = world();
    let hit = false;
    for (let i = 0; i < 120 && !hit; i += 1) {
      const r = stepShotBall(b, w, 1 / 60);
      expect(b.y).toBeGreaterThanOrEqual(w.floorY + w.ballRadius - 1e-9);
      if (r.floorHit) hit = true;
    }
    expect(hit).toBe(true);
    expect(b.vy).toBeGreaterThan(0);
  });

  it('篮板反弹：正面撞板后被弹回 +Z，标记 touchedBoard 且不重复触发', () => {
    const b = ball(0.1, 3.4, -6.44, 0, 0, -5);
    const w = world();
    const r = stepShotBall(b, w, 1 / 60);
    expect(r.boardHit).toBe(true);
    expect(b.touchedBoard).toBe(true);
    expect(b.vz).toBeGreaterThan(0);
    expect(b.z).toBeGreaterThanOrEqual(w.boardZ + w.ballRadius - 1e-9);
    const r2 = stepShotBall(b, w, 1 / 60);
    expect(r2.boardHit).toBe(false);
  });

  it('篮筐圆环碰撞：从外侧撞筐被弹开，标记 touchedRim', () => {
    const b = ball(0.48 + 0.15, 3.05, -6.0, -2.5, 0, 0);
    const w = world();
    const r = stepShotBall(b, w, 1 / 60);
    expect(r.rimHit).toBe(true);
    expect(b.touchedRim).toBe(true);
    expect(b.vx).toBeGreaterThan(0);
  });

  it('空心入网：解出的力度垂直穿过篮筐中心，scored + swish，不碰筐板', () => {
    const w = world();
    const p = (10.157 - 5.2) / (12.8 - 5.2);
    const v = launchVelocity(0, p);
    const b = ball(0, 1.55, 0.6, v.vx, v.vy, v.vz);
    let scored = false;
    let swish = false;
    for (let i = 0; i < 180 && !scored; i += 1) {
      const r = stepShotBall(b, w, 1 / 60);
      if (r.scored) {
        scored = true;
        swish = r.swish;
      }
    }
    expect(scored).toBe(true);
    expect(swish).toBe(true);
    expect(b.touchedRim).toBe(false);
    expect(b.touchedBoard).toBe(false);
  });

  it('偏得太离谱：不会进球，最终落地或出界', () => {
    const v = launchVelocity(0.5, 1);
    const b = ball(0, 1.55, 0.6, v.vx, v.vy, v.vz);
    let scored = false;
    let ended = false;
    for (let i = 0; i < 300; i += 1) {
      const r = stepShotBall(b, world(), 1 / 60);
      if (r.scored) scored = true;
      if (r.out || r.floorHit) {
        ended = true;
        break;
      }
    }
    expect(scored).toBe(false);
    expect(ended).toBe(true);
  });
});

describe('ballistics · guideArc 理想弧线', () => {
  it('给出 count 个采样点与下降穿越平面交点', () => {
    const v = launchVelocity(0, (10.157 - 5.2) / 7.6);
    const arc = guideArc({ x: 0, y: 1.55, z: 0.6 }, v, { gravity: -12, planeY: 3.05, count: 12 });
    expect(arc.points).toHaveLength(12);
    expect(arc.cross).not.toBeNull();
    expect(arc.cross!.t).toBeGreaterThan(1.0);
    expect(arc.cross!.t).toBeLessThan(1.5);
    expect(Math.abs(arc.cross!.x)).toBeLessThan(1e-6);
    expect(arc.cross!.z).toBeCloseTo(-6.0, 1);
    // 点沿 Z 单调向篮筐推进、Y 先升后降
    for (let i = 1; i < arc.points.length; i += 1) expect(arc.points[i]!.z).toBeLessThan(arc.points[i - 1]!.z);
    expect(arc.points[0]!.y).toBeGreaterThan(1.55);
  });

  it('力度太小（顶点低于平面）时没有交点，仍返回采样点', () => {
    const v = launchVelocity(0, 0.05);
    const arc = guideArc({ x: 0, y: 1.55, z: 0.6 }, v, { gravity: -12, planeY: 3.05, count: 8 });
    expect(arc.cross).toBeNull();
    expect(arc.points).toHaveLength(8);
  });
});