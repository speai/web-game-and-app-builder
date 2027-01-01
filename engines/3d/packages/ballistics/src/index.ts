// @games3d/ballistics —— 零依赖抛体与投篮碰撞纯函数（0.7.0 新增底座，供 kernel-hoops 与任意弹道玩法复用）。
// 约定：three 右手坐标系（+X 向右、+Y 向上、-Z 朝篮筐）；单位近似米；重力为负值。
// 全部函数只读写传入的普通对象，不读时钟 / 不掷随机 / 不依赖 DOM，可被内核逐帧确定性调用。

export interface BallBody {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** 本次飞行是否碰过篮筐管 */
  touchedRim: boolean;
  /** 本次飞行是否碰过篮板 */
  touchedBoard: boolean;
}

export interface ShotWorld {
  /** 重力加速度（m/s²，负值向下） */
  gravity: number;
  /** 球半径 */
  ballRadius: number;
  /** 篮筐圆环半径（圆心到筐管中心的距离） */
  rimRadius: number;
  /** 筐管半径 */
  rimTube: number;
  /** 篮筐中心（可随 time 水平移动，由调用方每步写入） */
  hoopX: number;
  hoopY: number;
  hoopZ: number;
  /** 篮板正面 z 平面（在篮筐后方，法线朝 +Z / 玩家） */
  boardZ: number;
  boardHalfWidth: number;
  boardBottomY: number;
  boardTopY: number;
  /** 地面高度（球心最低 = floorY + ballRadius） */
  floorY: number;
  floorRestitution: number;
  rimRestitution: number;
  boardRestitution: number;
}

export interface ShotStepResult {
  /** 本步完成进球（向下穿过篮筐平面且交点完全在有效内径内） */
  scored: boolean;
  /** 空心入网：进球且未碰筐、未碰板 */
  swish: boolean;
  /** 打板进球：碰到篮板且未碰筐后入网 */
  bank: boolean;
  /** 本步与筐发生碰撞 */
  rimHit: boolean;
  /** 本步与篮板发生碰撞 */
  boardHit: boolean;
  /** 本步与地面发生碰撞 */
  floorHit: boolean;
  /** 出界（横向 / 前后 / 过高） */
  out: boolean;
}

export interface ArcSample {
  t: number;
  x: number;
  y: number;
  z: number;
}

export interface GuideArc {
  points: ArcSample[];
  /** 下降穿过目标平面（篮筐平面）的时刻 / 落点；弧线顶点低于平面时为 null */
  cross: { t: number; x: number; z: number } | null;
}

/** 默认出手仰角（弧度，约 52.7°）：固定仰角，只让玩家控制左右偏航与力度。 */
export const LAUNCH_PITCH = 1.02;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * 由「偏航角 yaw（弧度，+ 向右）+ 力度 power（0..1）」得到出手速度向量。
 * 速度大小在 [minSpeed, maxSpeed] 间线性映射；仰角固定 LAUNCH_PITCH。
 */
export function launchVelocity(
  yaw: number,
  power: number,
  minSpeed = 5.2,
  maxSpeed = 12.8,
  pitch = LAUNCH_PITCH,
): { vx: number; vy: number; vz: number; speed: number } {
  const p = clamp(power, 0, 1);
  const speed = minSpeed + (maxSpeed - minSpeed) * p;
  const cp = Math.cos(pitch);
  return {
    vx: Math.sin(yaw) * cp * speed,
    vy: Math.sin(pitch) * speed,
    vz: -Math.cos(yaw) * cp * speed,
    speed,
  };
}

/**
 * 推进一个物理步（半隐式欧拉），并处理篮板 / 篮筐圆环 / 地面碰撞与进球判定。
 * 会原地修改 ball 的坐标、速度与 touched* 标记。
 */
export function stepShotBall(ball: BallBody, world: ShotWorld, dt: number): ShotStepResult {
  const r = world.ballRadius;
  const px = ball.x;
  const py = ball.y;
  const pz = ball.z;

  // 1) 积分
  ball.vy += world.gravity * dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;

  let rimHit = false;
  let boardHit = false;
  let floorHit = false;

  // 2) 篮板：面朝 +Z，球从正面撞上才反弹
  if (
    ball.vz < 0 &&
    ball.z - r < world.boardZ &&
    pz - r >= world.boardZ - 0.35 &&
    Math.abs(ball.x - world.hoopX) <= world.boardHalfWidth + r * 0.5 &&
    ball.y >= world.boardBottomY - r * 0.6 &&
    ball.y <= world.boardTopY + r * 0.6
  ) {
    ball.z = world.boardZ + r;
    ball.vz = -ball.vz * world.boardRestitution;
    ball.vx *= 0.82;
    ball.vy *= 0.92;
    ball.touchedBoard = true;
    boardHit = true;
  }

  // 3) 篮筐圆环：把球心最近点投影到圆环中心线，按球-管距离做刚体碰撞
  {
    const dx = ball.x - world.hoopX;
    const dz = ball.z - world.hoopZ;
    const hd = Math.hypot(dx, dz);
    const nx = hd > 1e-6 ? dx / hd : 1;
    const nz = hd > 1e-6 ? dz / hd : 0;
    const qx = world.hoopX + nx * world.rimRadius;
    const qy = world.hoopY;
    const qz = world.hoopZ + nz * world.rimRadius;
    let ox = ball.x - qx;
    let oy = ball.y - qy;
    let oz = ball.z - qz;
    const d = Math.hypot(ox, oy, oz);
    const minD = r + world.rimTube;
    if (d < minD) {
      if (d < 1e-6) {
        ox = 0;
        oy = 1;
        oz = 0;
      } else {
        ox /= d;
        oy /= d;
        oz /= d;
      }
      ball.x = qx + ox * minD;
      ball.y = qy + oy * minD;
      ball.z = qz + oz * minD;
      const vn = ball.vx * ox + ball.vy * oy + ball.vz * oz;
      if (vn < 0) {
        const j = (1 + world.rimRestitution) * vn;
        ball.vx = (ball.vx - j * ox) * 0.9;
        ball.vy = (ball.vy - j * oy) * 0.9;
        ball.vz = (ball.vz - j * oz) * 0.9;
        rimHit = true;
      }
      ball.touchedRim = true;
    }
  }

  // 4) 地面：球心不低于 floorY + r；速度足够大才算一次弹地
  if (ball.y - r < world.floorY) {
    ball.y = world.floorY + r;
    if (ball.vy < 0) {
      if (ball.vy < -0.9) floorHit = true;
      ball.vy = -ball.vy * world.floorRestitution;
      ball.vx *= 0.86;
      ball.vz *= 0.86;
      if (Math.abs(ball.vy) < 0.45) ball.vy = 0;
    }
  }

  // 5) 进球：本步从平面上方穿到下方，线性插值求交点，完全落在有效内径内才计
  let scored = false;
  let swish = false;
  let bank = false;
  if (py > world.hoopY && ball.y <= world.hoopY) {
    const denom = py - ball.y;
    const t = denom > 1e-6 ? (py - world.hoopY) / denom : 0;
    const cx = px + (ball.x - px) * t;
    const cz = pz + (ball.z - pz) * t;
    const dist = Math.hypot(cx - world.hoopX, cz - world.hoopZ);
    if (dist <= world.rimRadius - r) {
      scored = true;
      swish = !ball.touchedRim && !ball.touchedBoard;
      bank = ball.touchedBoard && !ball.touchedRim;
    }
  }

  const out = Math.abs(ball.x) > 12 || ball.z > 9 || ball.z < world.boardZ - 4.5 || ball.y > 18;
  return { scored, swish, bank, rimHit, boardHit, floorHit, out };
}

/**
 * 预测一条无碰撞的理想抛物线（出手起点 + 初速度），并等间隔采样 count 个点。
 * 只用于瞄准辅助线 / 落点预估；真实飞行由 stepShotBall 决定。
 */
export function guideArc(
  origin: { x: number; y: number; z: number },
  vel: { vx: number; vy: number; vz: number },
  opts: { gravity: number; planeY: number; count: number; maxSeconds?: number },
): GuideArc {
  const g = opts.gravity;
  const maxT = opts.maxSeconds ?? 3.2;
  const count = Math.max(1, Math.floor(opts.count));
  let tCross: number | null = null;
  // 解 y(t) = y0 + vy t + 0.5 g t² = planeY 的两个根，取下降段（较大正根，且 t > 顶点时刻）
  const a = 0.5 * g;
  const b = vel.vy;
  const c = origin.y - opts.planeY;
  const disc = b * b - 4 * a * c;
  if (disc >= 0) {
    const sq = Math.sqrt(disc);
    const t1 = (-b - sq) / (2 * a);
    const t2 = (-b + sq) / (2 * a);
    const hi = Math.max(t1, t2);
    const lo = Math.min(t1, t2);
    if (hi > 0 && hi <= maxT) tCross = hi;
    else if (lo > 0 && lo <= maxT && lo > b / (2 * -a)) tCross = lo;
  }
  const tEnd = tCross !== null ? tCross : Math.min(maxT, 1.7);
  const points: ArcSample[] = [];
  // 从出手后一小段开始取点，避免第一颗点贴在球上
  const tFirst = Math.min(0.07, tEnd * 0.25);
  const tLast = tCross !== null ? tEnd * 0.94 : tEnd;
  for (let i = 0; i < count; i += 1) {
    const k = count === 1 ? 1 : (i + 1) / count;
    const t = tFirst + (tLast - tFirst) * k;
    points.push({
      t,
      x: origin.x + vel.vx * t,
      y: origin.y + vel.vy * t + 0.5 * g * t * t,
      z: origin.z + vel.vz * t,
    });
  }
  const cross = tCross !== null ? { t: tCross, x: origin.x + vel.vx * tCross, z: origin.z + vel.vz * tCross } : null;
  return { points, cross };
}