// 5 种相机机位：FollowCam / TopDownCam / OrbitCam / LaneCam / FirstPersonCam。
// 纯函数：输入机位配置 + 主体状态（+ 上一帧姿态），输出世界坐标姿态；Stage3D 只负责写回 three.PerspectiveCamera。

export type Vec3Tuple = readonly [number, number, number];

export type CameraRigKey = 'follow' | 'topdown' | 'orbit' | 'lane' | 'firstperson';
export const CAMERA_RIG_KEYS: readonly CameraRigKey[] = ['follow', 'topdown', 'orbit', 'lane', 'firstperson'];

export interface RigSubjectState {
  position: Vec3Tuple;
  /** 前进方向，默认 [0, 0, -1]（three 约定 -Z 朝前） */
  forward?: Vec3Tuple;
  /** 四元数风格的偏航 / 俯仰（弧度）；FirstPersonCam / OrbitCam 使用 */
  yaw?: number;
  pitch?: number;
}

export interface RigConfig {
  kind: CameraRigKey;
  /** 相机相对主体的偏移（follow / lane 用） */
  offset?: Vec3Tuple;
  /** 相机到主体的距离（orbit / topdown 的水平后撤） */
  distance?: number;
  /** 相机高度（topdown / follow） */
  height?: number;
  /** 俯仰角（弧度，orbit 用） */
  pitch?: number;
  /** 环绕角（弧度，orbit 用；覆盖 subject.yaw） */
  yaw?: number;
  /** 垂直视场角（度） */
  fov?: number;
  /** 平滑阻尼（1/秒）；0 表示不平滑 */
  damping?: number;
  /** 视线前瞻距离（follow / lane 用） */
  lookAhead?: number;
  /** 第一人称眼高 */
  eyeHeight?: number;
}

export interface CameraPose {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  up: [number, number, number];
}

const DEFAULT_FORWARD: Vec3Tuple = [0, 0, -1];

function normalize(v: Vec3Tuple): [number, number, number] {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (len < 1e-9) return [0, 0, -1];
  return [v[0] / len, v[1] / len, v[2] / len];
}

function add(a: Vec3Tuple, b: Vec3Tuple): [number, number, number] {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function lerp3(a: Vec3Tuple, b: Vec3Tuple, t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function smoothStep(previous: CameraPose | undefined, desired: CameraPose, dtMs: number, damping: number): CameraPose {
  if (!previous || !(damping > 0) || !(dtMs > 0)) return desired;
  const t = 1 - Math.exp(-damping * (dtMs / 1000));
  return {
    position: lerp3(previous.position, desired.position, t),
    target: lerp3(previous.target, desired.target, t),
    fov: previous.fov + (desired.fov - previous.fov) * t,
    up: desired.up,
  };
}

/** 计算某个机位在给定主体状态下的目标姿态 */
export function computeCameraPose(
  rig: RigConfig,
  subject: RigSubjectState,
  dtMs = 1000 / 60,
  previous?: CameraPose,
): CameraPose {
  const forward = normalize(subject.forward ?? DEFAULT_FORWARD);
  const p = subject.position;
  let desired: CameraPose;

  switch (rig.kind) {
    case 'follow': {
      const offset = rig.offset ?? [0, 3.2, 6.5];
      const lookAhead = rig.lookAhead ?? 3;
      const height = rig.height ?? 1.2;
      desired = {
        position: add(p, offset),
        target: [p[0] + forward[0] * lookAhead, p[1] + height + forward[1] * lookAhead, p[2] + forward[2] * lookAhead],
        fov: rig.fov ?? 60,
        up: [0, 1, 0],
      };
      break;
    }
    case 'topdown': {
      const height = rig.height ?? 14;
      const distance = rig.distance ?? 7;
      desired = {
        position: [p[0], p[1] + height, p[2] + distance],
        target: [p[0], p[1], p[2]],
        fov: rig.fov ?? 45,
        up: [0, 1, 0],
      };
      break;
    }
    case 'orbit': {
      const distance = rig.distance ?? 8;
      const yaw = rig.yaw ?? subject.yaw ?? 0.6;
      const pitch = rig.pitch ?? subject.pitch ?? 0.45;
      const horizontal = Math.cos(pitch) * distance;
      desired = {
        position: [
          p[0] + Math.sin(yaw) * horizontal,
          p[1] + Math.sin(pitch) * distance,
          p[2] + Math.cos(yaw) * horizontal,
        ],
        target: [p[0], p[1], p[2]],
        fov: rig.fov ?? 50,
        up: [0, 1, 0],
      };
      break;
    }
    case 'lane': {
      const offset = rig.offset ?? [0, 2.4, 5.5];
      const lookAhead = rig.lookAhead ?? 4;
      desired = {
        position: add(p, offset),
        target: [p[0], p[1] + 0.9, p[2] - lookAhead],
        fov: rig.fov ?? 55,
        up: [0, 1, 0],
      };
      break;
    }
    case 'firstperson': {
      const eyeHeight = rig.eyeHeight ?? 1.6;
      const yaw = subject.yaw ?? 0;
      const pitch = subject.pitch ?? 0;
      const dir: [number, number, number] = [
        Math.sin(yaw) * Math.cos(pitch),
        Math.sin(pitch),
        -Math.cos(yaw) * Math.cos(pitch),
      ];
      const eye: [number, number, number] = [p[0], p[1] + eyeHeight, p[2]];
      desired = {
        position: eye,
        target: add(eye, dir),
        fov: rig.fov ?? 75,
        up: [0, 1, 0],
      };
      break;
    }
    default: {
      // 穷尽检查：运行期传错 kind 时抛错而不是悄悄回退
      throw new RangeError(`unknown camera rig kind: ${String((rig as { kind?: unknown }).kind)}`);
    }
  }

  return smoothStep(previous, desired, dtMs, rig.damping ?? 0);
}

/** 默认机位配置表：给模板一个不改参数就能用的旗舰机位 */
export const DEFAULT_RIGS: Readonly<Record<CameraRigKey, RigConfig>> = {
  follow: { kind: 'follow', damping: 6 },
  topdown: { kind: 'topdown' },
  orbit: { kind: 'orbit', damping: 4 },
  lane: { kind: 'lane', damping: 8 },
  firstperson: { kind: 'firstperson' },
};