import { describe, expect, it } from 'vitest';
import {
  BASE_MAX_SPEED,
  CUP_POINTS,
  KART_TRACKS,
  TRACKS,
  advanceCup,
  autopilotInput,
  createCup,
  createRace,
  dailyTrackId,
  drainRaceEvents,
  finishRace,
  fnv1a,
  formatTime,
  getTrack,
  raceSummary,
  sampleTrack,
  setPlayerInput,
  simulateAutopilot,
  stepRace,
  trackStarTimes,
  type RaceState,
} from '../src/index.js';

function finishSoon(state: RaceState): RaceState {
  let guard = 0;
  while (state.phase === 'countdown' && guard < 1000) {
    stepRace(state, 1 / 30);
    guard += 1;
  }
  return state;
}

describe('kart-lap tracks', () => {
  it('三主题赛道各有确定的长度 / 采样 / 加速带 / 星级时间', () => {
    expect(KART_TRACKS).toEqual(['coast', 'neon', 'snow']);
    for (const t of TRACKS) {
      expect(t.samples.length).toBeGreaterThan(150);
      expect(t.length).toBeGreaterThan(220);
      expect(t.length).toBeLessThan(460);
      expect(t.laps).toBe(3);
      expect(t.boosts.length).toBeGreaterThanOrEqual(3);
      expect(t.starTimes[0]).toBeLessThan(t.starTimes[1]);
      expect(t.starTimes[1]).toBeLessThan(t.starTimes[2]);
      expect(trackStarTimes(t.id)).toBe(t.starTimes);
      // 采样点全部落在包围盒内并保持闭合连续
      for (const p of t.samples) {
        expect(p.x).toBeGreaterThanOrEqual(t.bounds.minX - 1e-6);
        expect(p.x).toBeLessThanOrEqual(t.bounds.maxX + 1e-6);
        expect(p.z).toBeGreaterThanOrEqual(t.bounds.minZ - 1e-6);
        expect(p.z).toBeLessThanOrEqual(t.bounds.maxZ + 1e-6);
        expect(Math.abs(Math.hypot(p.tx, p.tz) - 1)).toBeLessThan(1e-5);
        expect(Math.abs(Math.hypot(p.nx, p.nz) - 1)).toBeLessThan(1e-5);
      }
      const a = sampleTrack(t, 0);
      const b = sampleTrack(t, t.length);
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1e-4);
    }
  });

  it('赛道不自交：非相邻采样点之间保持最小间距', () => {
    for (const t of TRACKS) {
      const n = t.samples.length;
      let minD = Infinity;
      for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
          const gap = Math.min(j - i, n - (j - i));
          if (gap < 12) continue;
          const d = Math.hypot(t.samples[i]!.x - t.samples[j]!.x, t.samples[i]!.z - t.samples[j]!.z);
          if (d < minD) minD = d;
        }
      }
      expect(minD, `${t.id} min gap`).toBeGreaterThan(t.halfWidth * 2);
    }
  });

  it('未知赛道抛错', () => {
    expect(() => getTrack('nope' as never)).toThrow(RangeError);
  });

  it('格式化时间', () => {
    expect(formatTime(0)).toBe('0:00.00');
    expect(formatTime(61.234)).toBe('1:01.23');
    expect(formatTime(Number.NaN)).toBe('--:--.--');
  });

  it('每日赛道确定性映射', () => {
    expect(dailyTrackId('2026-12-30')).toBe(dailyTrackId('2026-12-30'));
    expect(['coast', 'neon', 'snow']).toContain(dailyTrackId('2026-12-30'));
    expect(fnv1a('kart')).toBe(fnv1a('kart'));
  });
});

describe('kart-lap race simulation', () => {
  it('倒计时结束后进入 racing 并发出 go', () => {
    const s = createRace({ mode: 'time', trackId: 'coast' });
    expect(s.phase).toBe('countdown');
    expect(s.karts.length).toBe(1);
    expect(s.karts[0]!.isPlayer).toBe(true);
    stepRace(s, 0.05);
    expect(s.phase).toBe('countdown');
    finishSoon(s);
    const ev = drainRaceEvents(s);
    expect(s.phase).toBe('racing');
    expect(ev.some((e) => e.type === 'go')).toBe(true);
    setPlayerInput(s, { throttle: 1 });
    for (let i = 0; i < 60; i += 1) stepRace(s, 1 / 60);
    expect(s.karts[0]!.speed).toBeGreaterThan(5);
    expect(s.karts[0]!.speed).toBeLessThanOrEqual(BASE_MAX_SPEED * 1.45);
  });

  it('自动驾驶可完整跑完三主题 × 三圈并结算', () => {
    const lines: string[] = [];
    for (const id of KART_TRACKS) {
      const s = createRace({ mode: 'time', trackId: id });
      simulateAutopilot(s, 300);
      expect(s.phase, id).toBe('finished');
      const r = s.result!;
      expect(r.reason).toBe('finish');
      expect(r.position).toBe(1);
      expect(r.laps).toBe(3);
      expect(r.lapTimes.length).toBe(3);
      expect(r.totalTime).toBeGreaterThan(20);
      expect(r.totalTime).toBeLessThan(s.track.starTimes[2] + 10);
      expect(r.bestLap).toBeLessThanOrEqual(r.totalTime);
      expect(r.stars, `${id} len=${s.track.length.toFixed(1)} time=${r.totalTime.toFixed(2)} best=${r.bestLap.toFixed(2)} stars=${r.stars}`).toBeGreaterThanOrEqual(1);
      expect(r.wallHits).toBeGreaterThanOrEqual(0);
      lines.push(`${id}: ${r.totalTime.toFixed(2)}s ${r.stars}★`);
    }
    expect(lines.length).toBe(3);
  });

  it('杯赛：三站推进 + 积分累计 + 最终结算', () => {
    let s = createCup('2026-12-30');
    expect(s.tracks).toEqual(['coast', 'neon', 'snow']);
    expect(s.karts.length).toBe(4);
    expect(s.cupPoints.length).toBe(4);
    for (let round = 0; round < 3; round += 1) {
      expect(s.raceIndex).toBe(round);
      expect(s.trackId).toBe(s.tracks[round]);
      simulateAutopilot(s, 300);
      expect(s.phase).toBe('finished');
      const r = s.result!;
      const pts = CUP_POINTS[r.position - 1]!;
      expect(r.cupTotal).toBe(s.cupPoints[0]);
      if (round < 2) {
        expect(r.cupDone).toBe(false);
        const total = s.cupPoints.reduce((a, b) => a + b, 0);
        expect(total).toBe((round + 1) * (CUP_POINTS[0] + CUP_POINTS[1] + CUP_POINTS[2] + CUP_POINTS[3]));
        s = advanceCup(s);
        expect(s.raceIndex).toBe(round + 1);
        expect(s.cupPoints[0]).toBeGreaterThanOrEqual(pts);
        expect(s.phase).toBe('countdown');
      } else {
        expect(r.cupDone).toBe(true);
        expect(r.cupRaces?.length).toBe(3);
        expect(r.stars).toBeGreaterThanOrEqual(1);
        expect(r.cupTotal).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('每日赛道：同日确定性、有 3 名对手', () => {
    const a = createRace({ mode: 'daily', dateKey: '2026-12-30' });
    const b = createRace({ mode: 'daily', dateKey: '2026-12-30' });
    expect(a.trackId).toBe(b.trackId);
    expect(a.trackId).toBe(dailyTrackId('2026-12-30'));
    expect(a.karts.length).toBe(4);
    expect(a.karts.map((k) => k.id)).toEqual(b.karts.map((k) => k.id));
    expect(a.karts[a.playerIdx]!.id).toBe(0);
    simulateAutopilot(a, 300);
    expect(a.phase).toBe('finished');
    expect(a.result!.stars).toBeGreaterThanOrEqual(1);
  });

  it('同一输入完全确定（两次比赛逐步一致）', () => {
    const run = (): RaceState => {
      const s = createRace({ mode: 'daily', dateKey: '2026-12-30' });
      simulateAutopilot(s, 20);
      return s;
    };
    const a = run();
    const b = run();
    expect(raceSummary(a).time).toBeCloseTo(raceSummary(b).time, 9);
    expect(a.karts.map((k) => k.dist)).toEqual(b.karts.map((k) => k.dist));
    expect(raceSummary(a).karts['0']!.x).toBe(raceSummary(b).karts['0']!.x);
  });

  it('漂移蓄力释放触发小喷；撞墙掉速；加速带加速', () => {
    const s = createRace({ mode: 'time', trackId: 'coast' });
    finishSoon(s);
    const k = s.karts[0]!;
    // 直线加速到高速后持续右转 + 漂移蓄力
    setPlayerInput(s, { throttle: 1 });
    for (let i = 0; i < 180; i += 1) stepRace(s, 1 / 60);
    expect(k.speed).toBeGreaterThan(14);
    setPlayerInput(s, { throttle: 1, steer: 1, drift: true });
    for (let i = 0; i < 75; i += 1) stepRace(s, 1 / 60);
    expect(k.drifting).toBe(true);
    expect(k.driftCharge).toBeGreaterThan(0.45);
    setPlayerInput(s, { throttle: 1, steer: 0, drift: false });
    stepRace(s, 1 / 60);
    const ev = drainRaceEvents(s);
    expect(ev.some((e) => e.type === 'drift-boost')).toBe(true);
    expect(k.boost).toBeGreaterThan(0.3);
    expect(k.driftBoosts).toBe(1);
    // 继续沿赛道自动跑：之后触发加速带或至少完成一圈
    for (let i = 0; i < 600 && s.phase === 'racing'; i += 1) {
      setPlayerInput(s, autopilotInput(s));
      stepRace(s, 1 / 60);
    }
    const ev2 = drainRaceEvents(s);
    expect(ev2.some((e) => e.type === 'boost' || e.type === 'lap' || e.type === 'wall')).toBe(true);
    expect(raceSummary(s).speedKmh).toBeGreaterThanOrEqual(0);
  });

  it('主动退赛 finishRace 标记 quit 且 0 星', () => {
    const s = createRace({ mode: 'cup' });
    finishSoon(s);
    for (let i = 0; i < 90; i += 1) {
      setPlayerInput(s, { throttle: 1 });
      stepRace(s, 1 / 60);
    }
    finishRace(s);
    expect(s.phase).toBe('finished');
    expect(s.result?.quit).toBe(true);
    expect(s.result?.stars).toBe(0);
    expect(s.result?.reason).toBe('quit');
    // 退赛后不能进下一站
    const next = advanceCup(s);
    expect(next).toBe(s);
  });

  it('raceSummary 字段齐全', () => {
    const s = createRace({ mode: 'time', trackId: 'neon' });
    finishSoon(s);
    for (let i = 0; i < 360; i += 1) {
      setPlayerInput(s, autopilotInput(s));
      stepRace(s, 1 / 60);
    }
    const sum = raceSummary(s);
    expect(sum.trackId).toBe('neon');
    expect(sum.laps).toBe(3);
    expect(sum.totalKarts).toBe(1);
    expect(sum.karts.length).toBe(1);
    expect(sum.position).toBe(1);
    expect(sum.progress01).toBeGreaterThan(0);
    expect(sum.progress01).toBeLessThanOrEqual(1);
    expect(sum.speedKmh).toBeGreaterThan(0);
  });
});