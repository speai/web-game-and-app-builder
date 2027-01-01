// @games3d/physics3d — 零依赖、确定性 3D 物理原语（球体 vs AABB / 圆 / 平面 / 射线）。
// 全部用 + - * / sqrt，不调用任何三角函数、时钟、随机或 DOM；同一输入逐位可复现。

export const PHYSICS3D_VERSION = '0.12.0';

/** 2D (XZ 平面) 接触信息。法线从「实体」指向「球」，可用来把球推出。 */
export interface Contact2D {
  hit: boolean;
  /** 单位法线 X（球 → 离开实体的方向） */
  nx: number;
  /** 单位法线 Z */
  nz: number;
  /** 穿透深度（> 0 表示已嵌入） */
  depth: number;
  /** 实体上离球心最近的点 */
  px: number;
  pz: number;
}

export function noContact2D(): Contact2D {
  return { hit: false, nx: 0, nz: 0, depth: 0, px: 0, pz: 0 };
}

/**
 * 圆（球在 XZ 平面的投影）对轴对齐矩形做最近点检测。
 * 用闭区间 clamp；球心在矩形内部时取最近的面作为推出方向（深度 = r + 到该面的距离）。
 */
export function sphereAabb2D(
  cx: number,
  cz: number,
  r: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
): Contact2D {
  const qx = cx < minX ? minX : cx > maxX ? maxX : cx;
  const qz = cz < minZ ? minZ : cz > maxZ ? maxZ : cz;
  const dx = cx - qx;
  const dz = cz - qz;
  const d2 = dx * dx + dz * dz;
  if (d2 > r * r) return noContact2D();
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    return { hit: true, nx: dx / d, nz: dz / d, depth: r - d, px: qx, pz: qz };
  }
  // 球心在矩形内（或正好在边界上）：沿最近的面推出
  const dLeft = cx - minX;
  const dRight = maxX - cx;
  const dNear = cz - minZ;
  const dFar = maxZ - cz;
  let best = dLeft;
  let nx = -1;
  let nz = 0;
  if (dRight < best) {
    best = dRight;
    nx = 1;
    nz = 0;
  }
  if (dNear < best) {
    best = dNear;
    nx = 0;
    nz = -1;
  }
  if (dFar < best) {
    best = dFar;
    nx = 0;
    nz = 1;
  }
  return { hit: true, nx, nz, depth: r + best, px: cx - nx * best, pz: cz - nz * best };
}

/** 可移动的 2D 球体（XZ 平面）：位置、速度、半径。resolve* 直接原地修改它。 */
export interface Body2D {
  x: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
}

export interface ResolveOptions {
  /** 恢复系数（0 = 完全非弹性，1 = 完全弹性） */
  restitution: number;
  /** 切向速度保留比例（1 = 不损失，0.98 = 轻微摩擦） */
  tangentRetain?: number;
  /** 实体自身速度（移动挡板 / 传送面）；默认 0 */
  svx?: number;
  svz?: number;
}

/**
 * 圆-矩形碰撞求解：先沿法线推出，再按相对速度做恢复系数反弹。
 * 只在接近（相对法向速度 < 0）时反弹，分离中的接触不叠加冲量。
 * 返回值里的 nx/nz 可用来给调用方发事件。
 */
export function resolveBodyAabb2D(
  body: Body2D,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  opts: ResolveOptions,
): Contact2D {
  const c = sphereAabb2D(body.x, body.z, body.r, minX, maxX, minZ, maxZ);
  if (!c.hit) return c;
  body.x += c.nx * c.depth;
  body.z += c.nz * c.depth;
  const svx = opts.svx ?? 0;
  const svz = opts.svz ?? 0;
  const rvx = body.vx - svx;
  const rvz = body.vz - svz;
  const vn = rvx * c.nx + rvz * c.nz;
  if (vn < 0) {
    const j = -(1 + opts.restitution) * vn;
    body.vx += j * c.nx;
    body.vz += j * c.nz;
    const retain = opts.tangentRetain ?? 1;
    if (retain < 1) {
      // 切向分量按保留比例衰减
      const tvx = rvx - vn * c.nx;
      const tvz = rvz - vn * c.nz;
      const loss = 1 - retain;
      body.vx -= tvx * loss;
      body.vz -= tvz * loss;
    }
  }
  return c;
}

/** 圆-圆碰撞（敌人 / 弹珠 / 圆形障碍）。法线从 (ox, oz) 处的圆指向 body。 */
export function sphereCircle2D(cx: number, cz: number, r: number, ox: number, oz: number, or: number): Contact2D {
  const dx = cx - ox;
  const dz = cz - oz;
  const rr = r + or;
  const d2 = dx * dx + dz * dz;
  if (d2 > rr * rr) return noContact2D();
  const d = Math.sqrt(d2);
  if (d > 1e-9) {
    return { hit: true, nx: dx / d, nz: dz / d, depth: rr - d, px: ox + (dx / d) * or, pz: oz + (dz / d) * or };
  }
  // 圆心重合：沿 +X 推出
  return { hit: true, nx: 1, nz: 0, depth: rr, px: ox, pz: oz };
}

export function resolveBodyCircle2D(
  body: Body2D,
  ox: number,
  oz: number,
  or: number,
  opts: ResolveOptions,
): Contact2D {
  const c = sphereCircle2D(body.x, body.z, body.r, ox, oz, or);
  if (!c.hit) return c;
  body.x += c.nx * c.depth;
  body.z += c.nz * c.depth;
  const svx = opts.svx ?? 0;
  const svz = opts.svz ?? 0;
  const vn = (body.vx - svx) * c.nx + (body.vz - svz) * c.nz;
  if (vn < 0) {
    const j = -(1 + opts.restitution) * vn;
    body.vx += j * c.nx;
    body.vz += j * c.nz;
  }
  return c;
}

/** 球在平面上的自由滚动积分（半隐式欧拉 + 线性阻力 + 速度上限）。 */
export interface IntegrateOptions {
  /** 最大速度（m/s）；<= 0 表示不限 */
  maxSpeed?: number;
  /** 线性阻力系数（1/s）：每秒保留 (1 - drag * dt) 的速度 */
  linearDrag?: number;
}

export function integrateBall2D(body: Body2D, ax: number, az: number, dt: number, opts: IntegrateOptions = {}): void {
  body.vx += ax * dt;
  body.vz += az * dt;
  const drag = opts.linearDrag ?? 0;
  if (drag > 0) {
    const damp = Math.max(0, 1 - drag * dt);
    body.vx *= damp;
    body.vz *= damp;
  }
  const maxSpeed = opts.maxSpeed ?? 0;
  if (maxSpeed > 0) {
    const s2 = body.vx * body.vx + body.vz * body.vz;
    if (s2 > maxSpeed * maxSpeed) {
      const k = maxSpeed / Math.sqrt(s2);
      body.vx *= k;
      body.vz *= k;
    }
  }
  body.x += body.vx * dt;
  body.z += body.vz * dt;
}

// ---------------------------------------------------------------------------
// 3D 原语（为后续 3D 玩法模板预留：弹珠台 / 3D 迷宫 / 推箱等共用同一套约定）
// ---------------------------------------------------------------------------

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface Contact3D {
  hit: boolean;
  nx: number;
  ny: number;
  nz: number;
  depth: number;
}

export function noContact3D(): Contact3D {
  return { hit: false, nx: 0, ny: 0, nz: 0, depth: 0 };
}

/** 3D 球体对 AABB 的最近点检测（球心在盒内时沿最近面推出）。 */
export function sphereAabb3D(
  center: Vec3Like,
  r: number,
  min: Vec3Like,
  max: Vec3Like,
): Contact3D {
  const qx = center.x < min.x ? min.x : center.x > max.x ? max.x : center.x;
  const qy = center.y < min.y ? min.y : center.y > max.y ? max.y : center.y;
  const qz = center.z < min.z ? min.z : center.z > max.z ? max.z : center.z;
  const dx = center.x - qx;
  const dy = center.y - qy;
  const dz = center.z - qz;
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 > r * r) return noContact3D();
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    return { hit: true, nx: dx / d, ny: dy / d, nz: dz / d, depth: r - d };
  }
  const cands: Array<[number, number, number, number]> = [
    [center.x - min.x, -1, 0, 0],
    [max.x - center.x, 1, 0, 0],
    [center.y - min.y, 0, -1, 0],
    [max.y - center.y, 0, 1, 0],
    [center.z - min.z, 0, 0, -1],
    [max.z - center.z, 0, 0, 1],
  ];
  let best = cands[0]!;
  for (let i = 1; i < cands.length; i += 1) {
    if (cands[i]![0] < best[0]) best = cands[i]!;
  }
  return { hit: true, nx: best[1], ny: best[2], nz: best[3], depth: r + best[0] };
}

export interface Vec3Velocity extends Vec3Like {
  vx: number;
  vy: number;
  vz: number;
}

/** 3D 球体对 AABB 推出 + 反弹（原地修改 velocity）。 */
export function resolveBodyAabb3D(body: Vec3Velocity, r: number, min: Vec3Like, max: Vec3Like, restitution: number): Contact3D {
  const c = sphereAabb3D(body, r, min, max);
  if (!c.hit) return c;
  body.x += c.nx * c.depth;
  body.y += c.ny * c.depth;
  body.z += c.nz * c.depth;
  const vn = body.vx * c.nx + body.vy * c.ny + body.vz * c.nz;
  if (vn < 0) {
    const j = -(1 + restitution) * vn;
    body.vx += j * c.nx;
    body.vy += j * c.ny;
    body.vz += j * c.nz;
  }
  return c;
}

export interface RayHit3D extends Contact3D {
  t: number;
}

/** 射线对 AABB 的 slab 求交；dir 不必归一化，t 的单位与 dir 一致。起点在盒内时返回 t=0。 */
export function rayAabb3D(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  min: Vec3Like,
  max: Vec3Like,
  tMax = Infinity,
): RayHit3D {
  let tmin = 0;
  let tmax = tMax;
  let hitAxis = -1;
  let hitSign = 0;
  const o = [ox, oy, oz];
  const d = [dx, dy, dz];
  const lo = [min.x, min.y, min.z];
  const hi = [max.x, max.y, max.z];
  for (let i = 0; i < 3; i += 1) {
    const oi = o[i]!;
    const di = d[i]!;
    if (di === 0) {
      if (oi < lo[i]! || oi > hi[i]!) return { hit: false, t: Infinity, nx: 0, ny: 0, nz: 0, depth: 0 };
      continue;
    }
    let t1 = (lo[i]! - oi) / di;
    let t2 = (hi[i]! - oi) / di;
    let sign = -1;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
      sign = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      hitAxis = i;
      hitSign = sign;
    }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return { hit: false, t: Infinity, nx: 0, ny: 0, nz: 0, depth: 0 };
  }
  const nx = hitAxis === 0 ? hitSign : 0;
  const ny = hitAxis === 1 ? hitSign : 0;
  const nz = hitAxis === 2 ? hitSign : 0;
  return { hit: true, t: tmin, nx, ny, nz, depth: 0 };
}

/** 2D (XZ) 轴对齐矩形重叠测试 */
export function aabb2DOverlap(
  aMinX: number,
  aMaxX: number,
  aMinZ: number,
  aMaxZ: number,
  bMinX: number,
  bMaxX: number,
  bMinZ: number,
  bMaxZ: number,
): boolean {
  return aMinX <= bMaxX && aMaxX >= bMinX && aMinZ <= bMaxZ && aMaxZ >= bMinZ;
}