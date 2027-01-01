// @games3d/kernel-cube-turn —— 方块转面（Cube Turn · 旗舰 09 · 0.15.0）类型 / 常量 / 3×3 整数旋转矩阵。
// 坐标约定：+X = R（右）、-X = L（左）、+Y = U（上）、-Y = D（下）、+Z = F（前）、-Z = B（后）。
// 「顺时针」= 从该面外侧正对该面看过去的顺时针（绕外法线 -90°）。

export type CubeFace = 'U' | 'D' | 'L' | 'R' | 'F' | 'B';
export type CubeMove = 'U' | "U'" | 'D' | "D'" | 'L' | "L'" | 'R' | "R'" | 'F' | "F'" | 'B' | "B'";
export type CubeMode = 'timed' | 'moves' | 'daily';
export type CubePhase = 'scrambling' | 'playing' | 'solved' | 'failed';
export type CubeFailReason = 'timeout' | 'moves' | null;

export const CUBE_FACES: readonly CubeFace[] = ['U', 'D', 'L', 'R', 'F', 'B'];
export const CUBE_MOVES: readonly CubeMove[] = ['U', "U'", 'D', "D'", 'L', "L'", 'R', "R'", 'F', "F'", 'B', "B'"];

/** 六个面：外法线轴与符号（0=x 1=y 2=z）。 */
export const FACE_AXIS: Record<CubeFace, { axis: 0 | 1 | 2; sign: 1 | -1 }> = {
  R: { axis: 0, sign: 1 },
  L: { axis: 0, sign: -1 },
  U: { axis: 1, sign: 1 },
  D: { axis: 1, sign: -1 },
  F: { axis: 2, sign: 1 },
  B: { axis: 2, sign: -1 },
};

/** 贴纸颜色序：0 U 白 / 1 D 黄 / 2 F 绿 / 3 B 蓝 / 4 R 红 / 5 L 橙。 */
export const CUBE_COLORS: readonly string[] = ['#f4f1e8', '#ffd23a', '#2fc06a', '#2f7bf0', '#e8403a', '#ff8a2a'];
export const COLOR_OF_FACE: Record<CubeFace, number> = { U: 0, D: 1, F: 2, B: 3, R: 4, L: 5 };

/** 打乱步数：限时 / 步数挑战 / 每日。 */
export const CUBE_SCRAMBLE_DEPTH = { timed: 12, moves: 12, daily: 14 } as const;
export const CUBE_DEFAULT_LIMITS = {
  timedSeconds: 90,
  dailySeconds: 120,
  movesBudget: 28,
} as const;

export type Mat3 = readonly [number, number, number, number, number, number, number, number, number];
export const MAT3_ID: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

/** 3×3 整数矩阵乘（行主序）：a·b。 */
export function mat3Mul(a: Mat3, b: Mat3): Mat3 {
  const out = new Array<number>(9).fill(0);
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) {
      out[r * 3 + c] = a[r * 3]! * b[c]! + a[r * 3 + 1]! * b[3 + c]! + a[r * 3 + 2]! * b[6 + c]!;
    }
  }
  return out as unknown as Mat3;
}

/** 把矩阵作用到整数向量上。 */
export function mat3Apply(m: Mat3, x: number, y: number, z: number): [number, number, number] {
  return [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];
}

/** 绕 +X / +Y / +Z 转 +90°（右手定则）的整数矩阵。 */
export const ROT_POS: readonly [Mat3, Mat3, Mat3] = [
  [1, 0, 0, 0, 0, -1, 0, 1, 0],
  [0, 0, 1, 0, 1, 0, -1, 0, 0],
  [0, -1, 0, 1, 0, 0, 0, 0, 1],
];

/** 绕轴转 ±90°：dir=+1 为绕 +axis 的右手 +90°；dir=-1 为其逆（即从正轴外侧看顺时针）。 */
export function rotQuarter(axis: 0 | 1 | 2, dir: 1 | -1): Mat3 {
  const m = ROT_POS[axis];
  if (dir === 1) return m;
  // 转置 = 逆矩阵（正交矩阵）
  return [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
}

/** 解析一步棋：面 + 是否逆时针。 */
export function parseMove(move: CubeMove | string): { face: CubeFace; prime: boolean } {
  const face = move[0] as CubeFace;
  if (!CUBE_FACES.includes(face)) throw new Error(`unknown cube move: ${move}`);
  return { face, prime: move.length > 1 && (move[1] === "'" || move[1] === '’') };
}

/** 一步棋对应的整数旋转矩阵（作用在位置向量与朝向矩阵左侧）。 */
export function moveMatrix(move: CubeMove | string): Mat3 {
  const { face, prime } = parseMove(move);
  const { axis, sign } = FACE_AXIS[face];
  // 顺时针（从外侧看）= 绕外法线 -90°；逆时针 = +90°。外法线为负轴时翻转。
  const dir = (prime ? 1 : -1) * sign;
  return rotQuarter(axis, dir as 1 | -1);
}

export function invertMove(move: CubeMove): CubeMove {
  return (move.length > 1 ? move[0] : `${move}'`) as CubeMove;
}