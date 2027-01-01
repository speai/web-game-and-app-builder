// 障碍 / 金币 / 道具的确定性生成器（只依赖状态与配置，不使用 Math.random / 时钟）。
// 公平性不变量（单测覆盖）：
//   - 同一 at 位置不会出现 3 条车道都被「混合类型」障碍堵死：整排门只可能是 3 个 hurdle 或 3 个 beam；
//   - 双障碍图案永远留 1 条空车道；S 形图案永远留 1 条完全空车道；
//   - 连续两个「整排门」之间至少隔一个普通图案；相邻图案间距 ≥ MIN_GAP_M。

import {
  DIFFICULTY_PARAMS,
  FIRST_POWER_AT,
  LANE_COUNT,
  MIN_GAP_M,
  MODE_PARAMS,
  POWER_INTERVAL,
  SPAWN_AHEAD,
} from './constants.js';
import type {
  CoinItem,
  LaneIndex,
  LaneRunnerState,
  ObstacleKind,
  PowerUpKind,
  ResolvedLaneRunnerConfig,
} from './types.js';

/** mulberry32 单步：返回 value（uint32）与下一状态 */
export function nextRng(seed: number): { value: number; state: number } {
  const state = (seed + 0x6d2b79f5) >>> 0;
  let r = Math.imul(state ^ (state >>> 15), state | 1);
  r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
  return { value: (r ^ (r >>> 14)) >>> 0, state };
}

function rand01(s: LaneRunnerState): number {
  const r = nextRng(s.rng);
  s.rng = r.state;
  return r.value / 4294967296;
}

function randInt(s: LaneRunnerState, n: number): number {
  const v = Math.floor(rand01(s) * n);
  return Math.min(n - 1, Math.max(0, v));
}

function pickKind(s: LaneRunnerState): ObstacleKind {
  const roll = rand01(s);
  if (roll < 0.38) return 'block';
  if (roll < 0.68) return 'hurdle';
  return 'beam';
}

function addObstacle(s: LaneRunnerState, kind: ObstacleKind, lane: LaneIndex, at: number): void {
  s.obstacles.push({ id: s.spawner.nextId++, kind, lane, at, resolved: false });
}

function addCoin(s: LaneRunnerState, lane: LaneIndex, at: number, y: number): void {
  const coin: CoinItem = { id: s.spawner.nextId++, lane, at, y };
  s.coinItems.push(coin);
}

/** 地面金币线：从 startAt 起 count 枚，间距 step（默认 2.2m） */
function addLine(s: LaneRunnerState, lane: LaneIndex, startAt: number, count: number, step = 2.2): void {
  for (let i = 0; i < count; i += 1) addCoin(s, lane, startAt + i * step, 0);
}

/** 跳跃弧线金币：跨过 at 处的矮栏（5 枚；峰值高度 1.45m） */
const ARC_HEIGHTS = [0.35, 1.0, 1.45, 1.0, 0.35] as const;
function addArc(s: LaneRunnerState, lane: LaneIndex, at: number): void {
  for (let i = 0; i < ARC_HEIGHTS.length; i += 1) addCoin(s, lane, at + (i - 2) * 1.65, ARC_HEIGHTS[i] ?? 0);
}

function chooseGap(s: LaneRunnerState, cfg: ResolvedLaneRunnerConfig): number {
  const diff = DIFFICULTY_PARAMS[cfg.difficulty];
  const mode = MODE_PARAMS[cfg.mode];
  const progress = Math.min(1, Math.max(0, s.elapsedMs / 1000 / mode.rampSeconds));
  const gapSeconds = (1.12 - 0.34 * progress) * diff.gapMul;
  const jitter = 0.92 + rand01(s) * 0.2;
  return Math.max(MIN_GAP_M, s.speed * gapSeconds * jitter);
}

function otherLane(s: LaneRunnerState, lane: LaneIndex): LaneIndex {
  const opts: LaneIndex[] = [];
  for (let l = 0; l < LANE_COUNT; l += 1) if (l !== lane) opts.push(l as LaneIndex);
  return opts[randInt(s, opts.length)] ?? (lane === 0 ? 1 : 0);
}

/**
 * 生成一个障碍图案（返回 [图案编号, 到下一个图案的推进距离]）。
 *  0 单障碍（block / hurdle / beam）      1 双车道障碍（留 1 条空道）
 *  2 整排矮栏（必须跳）                   3 整排横梁（必须滑）
 *  4 S 形双障碍（留 1 条完全空道）
 */
function spawnPattern(s: LaneRunnerState, at: number, gap: number, allowGates: boolean): [number, number] {
  const roll = rand01(s) * 100;
  let pattern: number;
  if (!allowGates) {
    pattern = roll < 55 ? 0 : 1;
  } else if (roll < 30) {
    pattern = 0;
  } else if (roll < 60) {
    pattern = 1;
  } else if (roll < 72) {
    pattern = 2;
  } else if (roll < 84) {
    pattern = 3;
  } else {
    pattern = 4;
  }

  if (pattern === 0) {
    const lane = randInt(s, LANE_COUNT) as LaneIndex;
    const kind = pickKind(s);
    addObstacle(s, kind, lane, at);
    if (kind === 'hurdle') {
      addArc(s, lane, at);
    } else if (kind === 'beam') {
      addLine(s, lane, at - 4.4, 5, 2.2);
    } else {
      addLine(s, otherLane(s, lane), at - 5.3, 5, 2.2);
    }
    return [0, gap];
  }

  if (pattern === 1) {
    const free = randInt(s, LANE_COUNT) as LaneIndex;
    const kinds: ObstacleKind[] = [pickKind(s), pickKind(s)];
    let k = 0;
    for (let lane = 0; lane < LANE_COUNT; lane += 1) {
      if (lane === free) continue;
      addObstacle(s, kinds[k] ?? 'block', lane as LaneIndex, at);
      k += 1;
    }
    addLine(s, free, at - 5.3, 6, 2.2);
    return [1, gap];
  }

  if (pattern === 2) {
    for (let lane = 0; lane < LANE_COUNT; lane += 1) addObstacle(s, 'hurdle', lane as LaneIndex, at);
    const arcLane = randInt(s, LANE_COUNT) as LaneIndex;
    addArc(s, arcLane, at);
    return [2, gap * 1.1];
  }

  if (pattern === 3) {
    for (let lane = 0; lane < LANE_COUNT; lane += 1) addObstacle(s, 'beam', lane as LaneIndex, at);
    const coinLane = randInt(s, LANE_COUNT) as LaneIndex;
    addLine(s, coinLane, at - 4.4, 5, 2.2);
    return [3, gap * 1.1];
  }

  // pattern 4：S 形双障碍，留 1 条完全空道
  const order = [0, 1, 2] as LaneIndex[];
  // Fisher–Yates（确定性）
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = randInt(s, i + 1);
    const tmp = order[i] as LaneIndex;
    order[i] = order[j] as LaneIndex;
    order[j] = tmp;
  }
  const laneA = order[0] as LaneIndex;
  const laneB = order[1] as LaneIndex;
  const safe = order[2] as LaneIndex;
  const secondAt = at + gap * 0.58;
  addObstacle(s, pickKind(s), laneA, at);
  addObstacle(s, pickKind(s), laneB, secondAt);
  addLine(s, safe, at - 4.0, 8, 2.2);
  return [4, gap + (secondAt - at) + gap * 0.12];
}

/** 把前方 SPAWN_AHEAD 米内的障碍 / 金币 / 道具补齐（原地修改 s） */
export function spawnAhead(s: LaneRunnerState, cfg: ResolvedLaneRunnerConfig): void {
  let guard = 0;
  while (s.spawner.nextObstacleAt < s.dist + SPAWN_AHEAD && guard < 16) {
    guard += 1;
    const at = s.spawner.nextObstacleAt;
    const gap = chooseGap(s, cfg);
    const elapsedSec = s.elapsedMs / 1000;
    const gapSinceGate = at - s.spawner.lastGateAt;
    const allowGates = elapsedSec >= 6 && gapSinceGate >= Math.max(24, gap * 2.4) && s.spawner.lastPattern !== 2 && s.spawner.lastPattern !== 3;
    const [pattern, advance] = spawnPattern(s, at, gap, allowGates);
    s.spawner.lastPattern = pattern;
    if (pattern === 2 || pattern === 3) s.spawner.lastGateAt = at;
    s.spawner.nextObstacleAt = at + advance;
  }

  if (cfg.powerUps && s.spawner.nextPowerAt >= 0) {
    let pguard = 0;
    while (s.spawner.nextPowerAt < s.dist + SPAWN_AHEAD && pguard < 8) {
      pguard += 1;
      const at = s.spawner.nextPowerAt;
      const blocked = (lane: number): boolean => s.obstacles.some((o) => o.lane === lane && Math.abs(o.at - at) < 4.4);
      const candidates: LaneIndex[] = [];
      for (let lane = 0; lane < LANE_COUNT; lane += 1) if (!blocked(lane)) candidates.push(lane as LaneIndex);
      if (candidates.length > 0) {
        const kind: PowerUpKind = s.spawner.powerCount % 2 === 0 ? 'shield' : 'magnet';
        const lane = candidates[randInt(s, candidates.length)] as LaneIndex;
        s.powerItems.push({ id: s.spawner.nextId++, kind, lane, at });
        s.spawner.powerCount += 1;
      }
      s.spawner.nextPowerAt += POWER_INTERVAL;
    }
  }
}

export { FIRST_POWER_AT };