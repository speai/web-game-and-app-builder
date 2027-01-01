import { describe, expect, it } from 'vitest';
import {
  aabb2DOverlap,
  integrateBall2D,
  PHYSICS3D_VERSION,
  rayAabb3D,
  resolveBodyAabb2D,
  resolveBodyAabb3D,
  resolveBodyCircle2D,
  sphereAabb2D,
  sphereAabb3D,
  sphereCircle2D,
  type Body2D,
  type Vec3Velocity,
} from '../src/index.js';

const OPTS = { restitution: 0.5, tangentRetain: 0.98 };

describe('physics3d · 2D 圆-矩形', () => {
  it('版本号', () => {
    expect(PHYSICS3D_VERSION).toBe('0.12.0');
  });

  it('侧面接触：法线指向球、深度正确、未接触返回 hit=false', () => {
    const c = sphereAabb2D(0.8, 0, 0.3, 1, 2, -1, 1);
    expect(c.hit).toBe(true);
    expect(c.nx).toBeCloseTo(-1, 6);
    expect(c.nz).toBeCloseTo(0, 6);
    expect(c.depth).toBeCloseTo(0.1, 6);
    const miss = sphereAabb2D(3, 0, 0.3, 1, 2, -1, 1);
    expect(miss.hit).toBe(false);
  });

  it('角接触：法线沿角点方向', () => {
    const c = sphereAabb2D(2.2, 1.2, 0.5, 1, 2, -1, 1);
    expect(c.hit).toBe(true);
    const inv = 1 / Math.sqrt(2);
    expect(c.nx).toBeCloseTo(inv, 5);
    expect(c.nz).toBeCloseTo(inv, 5);
    expect(c.depth).toBeCloseTo(0.5 - Math.SQRT2 * 0.2, 5);
  });

  it('球心在盒内：沿最近面推出，深度 = r + 到该面距离', () => {
    const c = sphereAabb2D(0.2, 0, 0.32, -0.5, 0.5, -0.5, 0.5);
    expect(c.hit).toBe(true);
    expect(c.nx).toBe(1);
    expect(c.nz).toBe(0);
    expect(c.depth).toBeCloseTo(0.32 + 0.3, 6);
  });

  it('反弹：朝墙冲的球反射并损失能量，分离中的球不二次加冲量', () => {
    const body: Body2D = { x: 0.75, z: 0, vx: 4, vz: 0, r: 0.3 };
    const c = resolveBodyAabb2D(body, 1, 3, -1, 1, OPTS);
    expect(c.hit).toBe(true);
    expect(body.x).toBeCloseTo(0.7, 6); // 推出到 x = minX - r
    expect(body.vx).toBeCloseTo(-2, 6); // 反向 + 恢复系数 0.5
    expect(body.vz).toBeCloseTo(0, 6);
    // 已在分离：再次求解不再改变速度
    body.vx = -3;
    resolveBodyAabb2D(body, 1, 3, -1, 1, OPTS);
    expect(body.vx).toBeCloseTo(-3, 6);
  });

  it('切向速度按 tangentRetain 衰减', () => {
    const body: Body2D = { x: 0.75, z: 0, vx: 4, vz: 2, r: 0.3 };
    resolveBodyAabb2D(body, 1, 3, -1, 1, { restitution: 0.5, tangentRetain: 0.5 });
    expect(body.vx).toBeCloseTo(-2, 6);
    expect(body.vz).toBeCloseTo(1, 6);
  });

  it('移动挡板速度进入相对速度：挡板迎面推球时球被弹开，挡板背离时不再加冲量', () => {
    const away: Body2D = { x: 0.75, z: 0, vx: 0, vz: 0, r: 0.3 };
    resolveBodyAabb2D(away, 1, 3, -1, 1, { restitution: 0.5, svx: 2, svz: 0 });
    // 挡板向右（背离球）→ 相对法向速度 > 0（分离中）→ 不反弹
    expect(away.vx).toBeCloseTo(0, 6);
    expect(away.x).toBeCloseTo(0.7, 6);
    const hit: Body2D = { x: 0.75, z: 0, vx: 0, vz: 0, r: 0.3 };
    resolveBodyAabb2D(hit, 1, 3, -1, 1, { restitution: 0.5, svx: -2, svz: 0 });
    // 挡板向左（迎面推球）→ 球被推向 -x，速度 -3
    expect(hit.vx).toBeCloseTo(-3, 6);
  });
});

describe('physics3d · 圆-圆', () => {
  it('接触法线从障碍圆指向运动球', () => {
    const c = sphereCircle2D(1.2, 0, 0.3, 1, 0, 0.3);
    expect(c.hit).toBe(true);
    expect(c.nx).toBeCloseTo(1, 6);
    expect(c.depth).toBeCloseTo(0.4, 6);
  });
  it('同心：沿 +X 推出', () => {
    const c = sphereCircle2D(1, 1, 0.3, 1, 1, 0.4);
    expect(c.hit).toBe(true);
    expect(c.nx).toBe(1);
    expect(c.depth).toBeCloseTo(0.7, 6);
  });
  it('resolveBodyCircle2D 反弹', () => {
    const body: Body2D = { x: 1.2, z: 0, vx: -3, vz: 0, r: 0.3 };
    resolveBodyCircle2D(body, 1, 0, 0.3, { restitution: 0.5 });
    expect(body.x).toBeCloseTo(1.6, 6);
    expect(body.vx).toBeCloseTo(1.5, 6);
  });
});

describe('physics3d · 积分', () => {
  it('半隐式欧拉 + 阻力 + 速度上限', () => {
    const b: Body2D = { x: 0, z: 0, vx: 0, vz: 0, r: 0.3 };
    integrateBall2D(b, 10, 0, 0.1, { maxSpeed: 5, linearDrag: 0 });
    expect(b.vx).toBeCloseTo(1, 6);
    expect(b.x).toBeCloseTo(0.1, 6);
    integrateBall2D(b, 500, 0, 0.1, { maxSpeed: 5 });
    expect(Math.hypot(b.vx, b.vz)).toBeCloseTo(5, 6);
    const c: Body2D = { x: 0, z: 0, vx: 10, vz: 0, r: 0.3 };
    integrateBall2D(c, 0, 0, 0.5, { linearDrag: 1 });
    expect(c.vx).toBeCloseTo(5, 6);
  });
  it('无倾斜无速度时原地不动（确定性）', () => {
    const b: Body2D = { x: 2.5, z: -1.25, vx: 0, vz: 0, r: 0.3 };
    for (let i = 0; i < 600; i += 1) integrateBall2D(b, 0, 0, 1 / 60, { maxSpeed: 8, linearDrag: 1.6 });
    expect(b.x).toBe(2.5);
    expect(b.z).toBe(-1.25);
    expect(b.vx).toBe(0);
  });
});

describe('physics3d · 3D 原语', () => {
  it('sphereAabb3D：落在盒顶', () => {
    const c = sphereAabb3D({ x: 0, y: 1.2, z: 0 }, 0.3, { x: -1, y: -1, z: -1 }, { x: 1, y: 1, z: 1 });
    expect(c.hit).toBe(true);
    expect(c.ny).toBeCloseTo(1, 6);
    expect(c.depth).toBeCloseTo(0.1, 6);
  });
  it('sphereAabb3D：盒内沿最近面推出', () => {
    const c = sphereAabb3D({ x: 0.7, y: 0, z: 0 }, 0.3, { x: -1, y: -1, z: -1 }, { x: 1, y: 1, z: 1 });
    expect(c.hit).toBe(true);
    expect(c.nx).toBe(1);
    expect(c.depth).toBeCloseTo(0.6, 6);
  });
  it('resolveBodyAabb3D：落地反弹', () => {
    const b: Vec3Velocity = { x: 0, y: 1.2, z: 0, vx: 0, vy: -4, vz: 0 };
    resolveBodyAabb3D(b, 0.3, { x: -1, y: -1, z: -1 }, { x: 1, y: 1, z: 1 }, 0.5);
    expect(b.y).toBeCloseTo(1.3, 6);
    expect(b.vy).toBeCloseTo(2, 6);
  });
  it('rayAabb3D：命中近面并给出法线；未命中返回 hit=false', () => {
    const min = { x: -1, y: -1, z: -1 };
    const max = { x: 1, y: 1, z: 1 };
    const hit = rayAabb3D(-3, 0, 0, 1, 0, 0, min, max, 100);
    expect(hit.hit).toBe(true);
    expect(hit.t).toBeCloseTo(2, 6);
    expect(hit.nx).toBe(-1);
    const miss = rayAabb3D(-3, 5, 0, 1, 0, 0, min, max, 100);
    expect(miss.hit).toBe(false);
    const limited = rayAabb3D(-3, 0, 0, 1, 0, 0, min, max, 1);
    expect(limited.hit).toBe(false);
    const inside = rayAabb3D(0, 0, 0, 1, 0, 0, min, max, 10);
    expect(inside.hit).toBe(true);
    expect(inside.t).toBe(0);
  });
  it('aabb2DOverlap', () => {
    expect(aabb2DOverlap(0, 1, 0, 1, 0.5, 2, 0.5, 2)).toBe(true);
    expect(aabb2DOverlap(0, 1, 0, 1, 1.01, 2, 0, 1)).toBe(false);
  });
});