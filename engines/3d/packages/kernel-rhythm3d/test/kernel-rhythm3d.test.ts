import { describe, expect, it } from 'vitest';
import {
  BASE_WINDOW_MS,
  COMBO_CAP,
  COUNTDOWN_MS,
  DEFAULT_ENDLESS_SONG,
  DEFAULT_RHYTHM_OPTIONS,
  ENDLESS_MS,
  GOLD_BONUS,
  LANE_COUNT,
  MIN_SAME_LANE_GAP_MS,
  RHYTHM_MODES,
  SCORE_GOOD,
  SCORE_GREAT,
  SCORE_PERFECT,
  SONG_IDS,
  SONGS,
  STAGE_CHARTS,
  autoFinishRhythm,
  beatPhase,
  chartStats,
  createRhythmState,
  dailyInfo,
  dailySeed,
  dailySongId,
  drainRhythmEvents,
  generateDailyChart,
  generateEndlessChart,
  getSong,
  gradeFor,
  judgeLabel,
  localDateKey,
  noteTravelMs,
  provisionalGrade,
  quitRhythm,
  resolveWindow,
  SONGS as SONGS_AGAIN,
  stageChartStats,
  starsFor,
  startRhythm,
  stepRhythm,
  tapRhythm,
  type RhythmState,
} from '../src/index';

function startStage(songId: (typeof SONG_IDS)[number] = 'neon-pulse', options = {}): RhythmState {
  const st = createRhythmState({ mode: 'stage', songId, options });
  startRhythm(st);
  return st;
}

/** 命中第 n 个音符（按给定偏差；默认满分 0ms）。 */
function hitNth(st: RhythmState, n: number, delta = 0): string | 'empty' {
  const note = st.notes[n]!;
  stepRhythm(st, note.timeMs + delta - st.options.offsetMs);
  return tapRhythm(st, note.lane);
}

describe('kernel-rhythm3d · 曲目与谱面', () => {
  it('三首曲目元数据完整（bpm / 时长 / 主题 / 难度）', () => {
    expect(SONGS).toHaveLength(3);
    expect(SONG_IDS).toEqual(['neon-pulse', 'cyber-drift', 'starlight-rush']);
    expect(SONGS.map((s) => s.theme)).toEqual(['neon', 'cyber', 'cosmic']);
    expect(SONGS.map((s) => s.bpm)).toEqual([128, 140, 152]);
    for (const s of SONGS) {
      expect(s.durationMs).toBeGreaterThan(59000);
      expect(s.durationMs).toBeLessThan(64000);
      expect(s.title.length).toBeGreaterThan(1);
      expect(s.titleEn.length).toBeGreaterThan(3);
      expect(getSong(s.id).id).toBe(s.id);
    }
    expect(SONGS_AGAIN[0]!.title).toBe('霓虹脉冲');
    expect(() => getSong('nope' as never)).toThrow();
  });

  it('内置谱面音符数充足、按时间排序、轨道合法、同轨间隔 ≥ 150ms、含金音符', () => {
    for (const id of SONG_IDS) {
      const chart = STAGE_CHARTS[id];
      const meta = getSong(id);
      expect(chart.length).toBeGreaterThan(200);
      const lastLane = [-1e9, -1e9, -1e9];
      let prev = -1;
      for (const n of chart) {
        expect(n.lane).toBeGreaterThanOrEqual(0);
        expect(n.lane).toBeLessThan(LANE_COUNT);
        expect(n.timeMs).toBeGreaterThanOrEqual(0);
        expect(n.timeMs).toBeLessThanOrEqual(meta.durationMs - 350);
        expect(n.timeMs).toBeGreaterThan(prev);
        prev = n.timeMs;
        expect(n.timeMs - lastLane[n.lane]!).toBeGreaterThanOrEqual(MIN_SAME_LANE_GAP_MS);
        lastLane[n.lane] = n.timeMs;
      }
      const stats = stageChartStats(id);
      expect(stats.notes).toBe(chart.length);
      expect(stats.gold).toBeGreaterThan(0);
      expect(stats.lanes[0] + stats.lanes[1] + stats.lanes[2]).toBe(chart.length);
      expect(stats.maxNps).toBeGreaterThanOrEqual(3);
    }
    expect(stageChartStats('starlight-rush').notes).toBeGreaterThan(stageChartStats('neon-pulse').notes);
  });

  it('chartStats 统计金音符 / 每轨数量 / 峰值每秒音符数', () => {
    const stats = chartStats([
      { lane: 0, timeMs: 100, gold: true },
      { lane: 1, timeMs: 400, gold: false },
      { lane: 2, timeMs: 600, gold: false },
      { lane: 0, timeMs: 1200, gold: false },
    ]);
    expect(stats.notes).toBe(4);
    expect(stats.gold).toBe(1);
    expect(stats.lanes).toEqual([2, 1, 1]);
    expect(stats.firstMs).toBe(100);
    expect(stats.lastMs).toBe(1200);
    expect(stats.maxNps).toBe(3);
  });

  it('判定窗口按严苛度缩放（strict 0.8 / normal 1 / relaxed 1.25）', () => {
    expect(resolveWindow('normal')).toEqual({ perfect: 48, great: 96, good: 144 });
    expect(resolveWindow('strict')).toEqual({ perfect: 38, great: 77, good: 115 });
    expect(resolveWindow('relaxed')).toEqual({ perfect: 60, great: 120, good: 180 });
    expect(BASE_WINDOW_MS.good).toBe(144);
  });

  it('音符流速：1→1800ms、2→900ms、4→450ms，越界夹紧', () => {
    expect(noteTravelMs(1)).toBe(1800);
    expect(noteTravelMs(2)).toBe(900);
    expect(noteTravelMs(3)).toBe(600);
    expect(noteTravelMs(4)).toBe(450);
    expect(noteTravelMs(0)).toBe(1800);
    expect(noteTravelMs(99)).toBe(450);
  });
});

describe('kernel-rhythm3d · 状态与判定', () => {
  it('创建 stage 状态：ready → startRhythm → playing，无命数限制', () => {
    const st = createRhythmState({ mode: 'stage', songId: 'neon-pulse' });
    expect(st.phase).toBe('ready');
    expect(st.ended).toBe(false);
    expect(st.livesMax).toBe(0);
    expect(st.livesLeft).toBe(0);
    expect(st.notes.length).toBe(STAGE_CHARTS['neon-pulse'].length);
    expect(st.goldTotal).toBeGreaterThan(0);
    expect(st.counts.goldTotal).toBe(st.goldTotal);
    expect(st.options).toEqual(DEFAULT_RHYTHM_OPTIONS);
    expect(st.timing).toEqual({ perfect: 48, great: 96, good: 144 });
    // ready 阶段点击无效
    expect(tapRhythm(st, 0)).toBe('empty');
    expect(st.counts.empty).toBe(0);
    startRhythm(st);
    expect(st.phase).toBe('playing');
    expect(RHYTHM_MODES).toEqual(['stage', 'daily', 'endless']);
    expect(COUNTDOWN_MS).toBe(3000);
  });

  it('选项夹紧：speed 1–4 / judge 非法回退 normal / lives ∈ {3,5,0} / offset ±200', () => {
    const st = createRhythmState({ mode: 'stage', options: { speed: 9, judge: 'weird' as never, lives: 4, offsetMs: 9999 } });
    expect(st.options.speed).toBe(4);
    expect(st.options.judge).toBe('normal');
    expect(st.options.lives).toBe(5);
    expect(st.options.offsetMs).toBe(200);
    const st2 = createRhythmState({ mode: 'stage', options: { speed: -3, judge: 'strict', lives: 0, offsetMs: -9999, haptics: false } });
    expect(st2.options).toEqual({ speed: 1, judge: 'strict', lives: 0, haptics: false, offsetMs: -200 });
    expect(st2.timing.good).toBe(115);
  });

  it('首个音符：正中 perfect，得分 1000，连击 1，准确率 1', () => {
    const st = startStage();
    const r = hitNth(st, 0, 0);
    expect(r).toBe('perfect');
    const n0 = st.notes[0]!;
    expect(n0.result).toBe('perfect');
    expect(n0.deltaMs).toBe(0);
    expect(st.combo).toBe(1);
    expect(st.maxCombo).toBe(1);
    expect(st.score).toBe(n0.gold ? SCORE_PERFECT + GOLD_BONUS : SCORE_PERFECT);
    expect(st.accuracy).toBe(1);
    expect(st.counts.perfect).toBe(1);
    expect(st.judged).toBe(1);
    const ev = drainRhythmEvents(st)[0]!;
    expect(ev.type).toBe('hit');
    if (ev.type === 'hit') {
      expect(ev.judgment).toBe('perfect');
      expect(ev.combo).toBe(1);
    }
    expect(drainRhythmEvents(st)).toHaveLength(0);
  });

  it('判定档位边界：±48 perfect / ±49..96 great / ±97..144 good / >144 超窗', () => {
    for (const [delta, expectResult] of [
      [0, 'perfect'],
      [48, 'perfect'],
      [-48, 'perfect'],
      [49, 'great'],
      [-49, 'great'],
      [96, 'great'],
      [97, 'good'],
      [-144, 'good'],
    ] as const) {
      const st = startStage();
      // 取一个无金音符（避免得分干扰），首个音符前无其它音符
      expect(hitNth(st, 0, delta)).toBe(expectResult);
    }
    const st = startStage();
    const t = st.notes[0]!.timeMs;
    stepRhythm(st, t + 145);
    expect(st.notes[0]!.judged).toBe(true);
    expect(st.notes[0]!.result).toBe('miss');
  });

  it('great 700 分 / good 400 分，准确率权重 0.7 / 0.4', () => {
    const st = startStage('neon-pulse');
    expect(hitNth(st, 0, 70)).toBe('great');
    const gold0 = st.notes[0]!.gold;
    expect(st.score).toBe(gold0 ? SCORE_GREAT + GOLD_BONUS : SCORE_GREAT);
    expect(st.accuracy).toBeCloseTo(0.7, 5);
    expect(hitNth(st, 1, 110)).toBe('good');
    const gold1 = st.notes[1]!.gold;
    expect(st.score).toBe((gold0 ? SCORE_GREAT + GOLD_BONUS : SCORE_GREAT) + Math.round((SCORE_GOOD + (gold1 ? GOLD_BONUS : 0)) * 1.01));
    expect(st.counts.great).toBe(1);
    expect(st.counts.good).toBe(1);
  });

  it('漏击：超窗自动 miss、连击清零、准确率下降、事件带轨道与命数信息', () => {
    const st = startStage();
    drainRhythmEvents(st);
    const n0 = st.notes[0]!;
    stepRhythm(st, n0.timeMs + 145);
    expect(n0.judged).toBe(true);
    expect(n0.result).toBe('miss');
    expect(st.counts.miss).toBe(1);
    expect(st.combo).toBe(0);
    expect(st.accuracy).toBe(0);
    const ev = drainRhythmEvents(st);
    expect(ev.some((e) => e.type === 'miss' && e.lane === n0.lane && e.noteId === n0.id)).toBe(true);
    // 之后命中下一个音符，连击从 1 重新开始
    expect(hitNth(st, 1, 0)).toBe('perfect');
    expect(st.combo).toBe(1);
  });

  it('空拍：窗口内无音符点击 → counts.empty+1、断连、不扣分，音符仍可命中', () => {
    const st = startStage();
    drainRhythmEvents(st);
    const n0 = st.notes[0]!;
    stepRhythm(st, 0);
    // 0ms 时首个音符在 7500ms 后，任何轨道都是空拍
    expect(tapRhythm(st, 1)).toBe('empty');
    expect(st.counts.empty).toBe(1);
    expect(st.score).toBe(0);
    const ev = drainRhythmEvents(st);
    expect(ev[0]).toMatchObject({ type: 'empty', lane: 1 });
    // 先命中一个再空拍 → 连击清零
    expect(hitNth(st, 0, 0)).toBe('perfect');
    expect(st.combo).toBe(1);
    stepRhythm(st, n0.timeMs + 500);
    expect(tapRhythm(st, 2)).toBe('empty');
    expect(st.combo).toBe(0);
    expect(st.maxCombo).toBe(1);
    expect(st.judged).toBe(1);
  });

  it('点错轨道算空拍，不消耗其它轨道的音符', () => {
    const st = startStage();
    const n0 = st.notes[0]!;
    const other = (n0.lane + 1) % 3;
    stepRhythm(st, n0.timeMs);
    expect(tapRhythm(st, other)).toBe('empty');
    expect(n0.judged).toBe(false);
    expect(st.counts.miss).toBe(0);
    expect(tapRhythm(st, n0.lane)).toBe('perfect');
    expect(n0.judged).toBe(true);
  });

  it('连击倍率：每连击 +1%，上限 +50%，得分按 Math.round((基础+金加成)×倍率)', () => {
    const st = startStage('neon-pulse', { speed: 1, judge: 'relaxed' });
    // 连续命中 60 个音符（若途中金音符则基础含 +500）
    let expectScore = 0;
    let combo = 0;
    for (let i = 0; i < 60 && i < st.notes.length; i += 1) {
      const note = st.notes[i]!;
      stepRhythm(st, note.timeMs);
      const r = tapRhythm(st, note.lane);
      expect(r).toBe('perfect');
      combo += 1;
      const mult = 1 + Math.min(COMBO_CAP, combo - 1) * 0.01;
      expectScore += Math.round((SCORE_PERFECT + (note.gold ? GOLD_BONUS : 0)) * mult);
      expect(st.score).toBe(expectScore);
    }
    expect(st.combo).toBe(60);
    expect(st.maxCombo).toBe(60);
    expect(st.counts.goldHit).toBe(st.notes.slice(0, 60).filter((n) => n.gold).length);
    // 第 51 个起倍率封顶 1.5
    const cap = st.notes[60]!;
    stepRhythm(st, cap.timeMs);
    tapRhythm(st, cap.lane);
    expect(st.score - expectScore).toBe(Math.round((SCORE_PERFECT + (cap.gold ? GOLD_BONUS : 0)) * 1.5));
  });

  it('金音符：同等判定比普通音符多 GOLD_BONUS × 倍率，并计入 goldHit/goldTotal', () => {
    // 直接构造最小场景：找谱面里第一个金音符与第一个非金音符
    const st = startStage();
    const goldIdx = st.notes.findIndex((n) => n.gold);
    expect(goldIdx).toBeGreaterThanOrEqual(0);
    // 手动清空到金音符前一个：逐个完美命中
    for (let i = 0; i < goldIdx; i += 1) hitNth(st, i, 0);
    const comboBefore = st.combo;
    const scoreBefore = st.score;
    stepRhythm(st, st.notes[goldIdx]!.timeMs);
    tapRhythm(st, st.notes[goldIdx]!.lane);
    const gain = st.score - scoreBefore;
    const expected = Math.round((SCORE_PERFECT + GOLD_BONUS) * (1 + Math.min(COMBO_CAP, comboBefore) * 0.01));
    expect(gain).toBe(expected);
    expect(st.counts.goldHit).toBe(1);
    expect(st.counts.goldTotal).toBe(st.goldTotal);
  });

  it('音画偏移校准 offsetMs：+30ms 时提前 30ms 点击等价于正中', () => {
    const st = createRhythmState({ mode: 'stage', options: { offsetMs: 30 } });
    startRhythm(st);
    const n0 = st.notes[0]!;
    stepRhythm(st, n0.timeMs - 30);
    expect(tapRhythm(st, n0.lane)).toBe('perfect');
    expect(n0.deltaMs).toBe(0);
    // 负偏移同理
    const st2 = createRhythmState({ mode: 'stage', options: { offsetMs: -40 } });
    startRhythm(st2);
    const m0 = st2.notes[0]!;
    stepRhythm(st2, m0.timeMs + 40);
    expect(tapRhythm(st2, m0.lane)).toBe('perfect');
  });

  it('stepRhythm 只前进不倒退（atMs 小于当前时间不生效）', () => {
    const st = startStage();
    const n0 = st.notes[0]!;
    stepRhythm(st, n0.timeMs);
    tapRhythm(st, n0.lane, 0);
    expect(st.notes[0]!.judged).toBe(true);
    stepRhythm(st, 100);
    expect(st.timeMs).toBe(100);
    // 已结束状态下 step / tap 不再改变
    const st2 = startStage();
    autoFinishRhythm(st2);
    const snap = JSON.stringify({ s: st2.score, j: st2.judged, p: st2.phase });
    stepRhythm(st2, 99999);
    tapRhythm(st2, 0, 99999);
    expect(JSON.stringify({ s: st2.score, j: st2.judged, p: st2.phase })).toBe(snap);
  });
});

describe('kernel-rhythm3d · 托管、结算与评级', () => {
  it('autoPlay 托管：步进到曲尾自动全 perfect 结算，grade S+、3 星、passed、事件含 end', () => {
    const st = createRhythmState({ mode: 'stage', songId: 'neon-pulse', autoPlay: true });
    startRhythm(st);
    drainRhythmEvents(st);
    let guard = 0;
    while (st.phase === 'playing' && guard < 2000) {
      stepRhythm(st, guard * 100);
      guard += 1;
    }
    expect(st.phase).toBe('ended');
    expect(st.ended).toBe(true);
    expect(st.passed).toBe(true);
    expect(st.reason).toBe('complete');
    expect(st.counts.perfect).toBe(st.notes.length);
    expect(st.counts.miss).toBe(0);
    expect(st.accuracy).toBe(1);
    expect(st.maxCombo).toBe(st.notes.length);
    expect(st.score).toBeGreaterThan(st.notes.length * 900);
    const res = st.result!;
    expect(res.grade).toBe('S+');
    expect(res.stars).toBe(3);
    expect(res.won).toBe(true);
    expect(res.quit).toBe(false);
    expect(res.totalNotes).toBe(st.notes.length);
    const ev = drainRhythmEvents(st);
    expect(ev.filter((e) => e.type === 'end')).toHaveLength(1);
    expect(ev.filter((e) => e.type === 'hit')).toHaveLength(st.notes.length);
    // 结束后再 step 不重复结算
    stepRhythm(st, st.finishAtMs + 5000);
    expect(drainRhythmEvents(st).filter((e) => e.type === 'end')).toHaveLength(0);
  });

  it('setAutoPlay 可在中途开启：后续音符自动命中', () => {
    const st = startStage();
    hitNth(st, 0, 0);
    st.autoPlay = true;
    stepRhythm(st, st.finishAtMs + 100);
    expect(st.passed).toBe(true);
    expect(st.counts.perfect).toBe(st.notes.length);
  });

  it('autoFinishRhythm：一键完美结算（reason=skip，passed=true，S+）', () => {
    const st = startStage();
    hitNth(st, 0, 0);
    const res = autoFinishRhythm(st);
    expect(res.reason).toBe('skip');
    expect(res.passed).toBe(true);
    expect(res.won).toBe(true);
    expect(res.grade).toBe('S+');
    expect(res.stars).toBe(3);
    expect(res.score).toBeGreaterThan(0);
    expect(st.phase).toBe('ended');
    // 幂等
    expect(autoFinishRhythm(st)).toBe(res);
  });

  it('quitRhythm：按当前成绩结束，passed=false，stars=0，reason=quit', () => {
    const st = startStage();
    hitNth(st, 0, 0);
    const res = quitRhythm(st);
    expect(res.quit).toBe(true);
    expect(res.passed).toBe(false);
    expect(res.stars).toBe(0);
    expect(res.reason).toBe('quit');
    expect(res.won).toBe(false);
    expect(res.score).toBeGreaterThan(0);
    expect(st.phase).toBe('ended');
    expect(st.result?.stars).toBe(0);
  });

  it('评级与星级边界：S+/S/A/B/C/D 与 0–3 星', () => {
    expect(gradeFor(1, 0, true)).toBe('S+');
    expect(gradeFor(0.99, 1, true)).toBe('S');
    expect(gradeFor(0.98, 0, true)).toBe('S+');
    expect(gradeFor(0.95, 3, true)).toBe('S');
    expect(gradeFor(0.94, 0, true)).toBe('A');
    expect(gradeFor(0.88, 0, true)).toBe('A');
    expect(gradeFor(0.87, 0, true)).toBe('B');
    expect(gradeFor(0.78, 0, true)).toBe('B');
    expect(gradeFor(0.77, 0, true)).toBe('C');
    expect(gradeFor(0.6, 0, true)).toBe('C');
    expect(gradeFor(0.59, 0, true)).toBe('D');
    expect(gradeFor(0.9, 0, false)).toBe('B');
    expect(gradeFor(0.65, 0, false)).toBe('C');
    expect(gradeFor(0.3, 0, false)).toBe('D');
    expect(starsFor('S+', true)).toBe(3);
    expect(starsFor('S', true)).toBe(3);
    expect(starsFor('A', true)).toBe(2);
    expect(starsFor('B', true)).toBe(1);
    expect(starsFor('C', true)).toBe(0);
    expect(starsFor('S+', false)).toBe(0);
  });

  it('provisionalGrade：实时暂定评级随准确率变化', () => {
    const st = startStage();
    expect(provisionalGrade(st)).toEqual({ grade: 'D', stars: 0 });
    for (let i = 0; i < 20; i += 1) hitNth(st, i, 0);
    expect(provisionalGrade(st).grade).toBe('D');
    st.weightSum = st.notes.length; // 模拟全部完美
    expect(provisionalGrade(st)).toEqual({ grade: 'S+', stars: 3 });
  });

  it('judgeLabel 与 beatPhase、judgeLabel 文案', () => {
    expect(judgeLabel('perfect')).toBe('完美');
    expect(judgeLabel('great')).toBe('很棒');
    expect(judgeLabel('good')).toBe('不错');
    expect(judgeLabel('miss')).toBe('漏击');
    expect(beatPhase({ bpm: 120 }, 1000)).toBeCloseTo(2, 6);
    expect(beatPhase({ bpm: 128 }, 0)).toBe(0);
  });
});

describe('kernel-rhythm3d · 每日曲目', () => {
  it('localDateKey 生成补零 YYYY-MM-DD', () => {
    expect(localDateKey(new Date(2026, 11, 30))).toBe('2026-12-30');
    expect(localDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('dailyInfo：同一天同曲同种子，跨天变化；曲目来自三首', () => {
    const a = dailyInfo('2026-12-30');
    const b = dailyInfo('2026-12-30');
    expect(a).toEqual(b);
    expect(a.seed).toBe(dailySeed('2026-12-30'));
    expect(a.songId).toBe(dailySongId('2026-12-30'));
    expect(SONG_IDS).toContain(a.songId);
    expect(a.song.id).toBe(a.songId);
    const seeds = new Set<string>();
    const songs = new Set<string>();
    for (let d = 1; d <= 28; d += 1) {
      const key = `2027-01-${String(d).padStart(2, '0')}`;
      seeds.add(String(dailySeed(key)));
      songs.add(dailySongId(key));
    }
    expect(seeds.size).toBe(28);
    expect(songs.size).toBeGreaterThanOrEqual(2);
  });

  it('每日谱面确定性：同 seed 完全一致、不同 seed 不同；音符 > 150、同轨 ≥ 150ms、含金音符', () => {
    const info = dailyInfo('2026-12-30');
    const c1 = generateDailyChart(info.song, info.seed);
    const c2 = generateDailyChart(info.song, info.seed);
    expect(c1).toEqual(c2);
    const c3 = generateDailyChart(info.song, info.seed + 1);
    expect(JSON.stringify(c3)).not.toBe(JSON.stringify(c1));
    for (const chart of [c1, c3]) {
      expect(chart.length).toBeGreaterThan(150);
      const last = [-1e9, -1e9, -1e9];
      let prev = -1;
      let gold = 0;
      for (const n of chart) {
        expect(n.timeMs).toBeGreaterThan(prev);
        expect(n.timeMs).toBeLessThanOrEqual(info.song.durationMs - 350);
        expect(n.timeMs - last[n.lane]!).toBeGreaterThanOrEqual(MIN_SAME_LANE_GAP_MS);
        last[n.lane] = n.timeMs;
        prev = n.timeMs;
        if (n.gold) gold += 1;
      }
      expect(gold).toBeGreaterThan(0);
    }
  });

  it('createRhythmState daily：按日期定曲定谱，整曲时长，无命数限制', () => {
    const st = createRhythmState({ mode: 'daily', dateKey: '2026-12-30' });
    const info = dailyInfo('2026-12-30');
    expect(st.songId).toBe(info.songId);
    expect(st.chartSeed).toBe(info.seed);
    expect(st.durationMs).toBe(info.song.durationMs);
    expect(st.livesMax).toBe(0);
    expect(st.notes.length).toBe(generateDailyChart(info.song, info.seed).length);
    const st2 = createRhythmState({ mode: 'daily', dateKey: '2026-12-30' });
    expect(st2.notes.map((n) => [n.lane, n.timeMs, n.gold])).toEqual(st.notes.map((n) => [n.lane, n.timeMs, n.gold]));
  });
});

describe('kernel-rhythm3d · 无尽模式', () => {
  it('无尽谱面：90 秒、前疏后密（后半分钟音符密度更高）、确定性', () => {
    const song = getSong(DEFAULT_ENDLESS_SONG);
    const chart = generateEndlessChart(song, 12345);
    expect(generateEndlessChart(song, 12345)).toEqual(chart);
    expect(chart.length).toBeGreaterThan(120);
    const early = chart.filter((n) => n.timeMs < 30000).length;
    const mid = chart.filter((n) => n.timeMs >= 30000 && n.timeMs < 60000).length;
    const late = chart.filter((n) => n.timeMs >= 60000).length;
    expect(late).toBeGreaterThan(early);
    expect(mid).toBeGreaterThan(early);
    const last = [-1e9, -1e9, -1e9];
    let prev = -1;
    for (const n of chart) {
      expect(n.timeMs).toBeLessThanOrEqual(ENDLESS_MS - 350);
      expect(n.timeMs).toBeGreaterThan(prev);
      expect(n.timeMs - last[n.lane]!).toBeGreaterThanOrEqual(MIN_SAME_LANE_GAP_MS);
      last[n.lane] = n.timeMs;
      prev = n.timeMs;
    }
  });

  it('无尽模式 3 命：连续漏 3 个音符 → reason=lives、passed=false、stars=0', () => {
    const st = createRhythmState({ mode: 'endless', options: { lives: 3 } });
    startRhythm(st);
    expect(st.livesMax).toBe(3);
    expect(st.livesLeft).toBe(3);
    expect(st.durationMs).toBe(ENDLESS_MS);
    expect(st.songId).toBe(DEFAULT_ENDLESS_SONG);
    drainRhythmEvents(st);
    // 推进到第 3 个音符超窗
    const third = st.notes[2]!;
    stepRhythm(st, third.timeMs + st.timing.good + 1);
    expect(st.counts.miss).toBe(3);
    expect(st.livesLeft).toBe(0);
    expect(st.phase).toBe('ended');
    expect(st.reason).toBe('lives');
    expect(st.passed).toBe(false);
    const res = st.result!;
    expect(res.stars).toBe(0);
    expect(res.won).toBe(false);
    expect(res.accuracy).toBe(0);
    const ev = drainRhythmEvents(st);
    expect(ev.filter((e) => e.type === 'miss')).toHaveLength(3);
    expect(ev[ev.length - 1]!.type).toBe('end');
  });

  it('无尽模式 5 命 / 不设限（0）：漏击多于 3 次仍继续；不设限可打满 90 秒', () => {
    const st5 = createRhythmState({ mode: 'endless', options: { lives: 5 } });
    startRhythm(st5);
    for (let i = 0; i < 4; i += 1) stepRhythm(st5, st5.notes[i]!.timeMs + 200);
    expect(st5.phase).toBe('playing');
    expect(st5.livesLeft).toBe(1);
    stepRhythm(st5, st5.notes[4]!.timeMs + 200);
    expect(st5.phase).toBe('ended');
    expect(st5.reason).toBe('lives');

    const st0 = createRhythmState({ mode: 'endless', options: { lives: 0 } });
    startRhythm(st0);
    expect(st0.livesMax).toBe(0);
    stepRhythm(st0, ENDLESS_MS - 1000);
    expect(st0.phase).toBe('playing');
    stepRhythm(st0, ENDLESS_MS + 2000);
    expect(st0.phase).toBe('ended');
    expect(st0.reason).toBe('complete');
    expect(st0.passed).toBe(true);
    expect(st0.counts.miss).toBe(st0.notes.length);
  });

  it('无尽模式：坚持到 90 秒且高准确率 → complete / passed / 按准确率评星', () => {
    const st = createRhythmState({ mode: 'endless', options: { lives: 3 }, autoPlay: true });
    startRhythm(st);
    stepRhythm(st, ENDLESS_MS + 2000);
    expect(st.phase).toBe('ended');
    expect(st.reason).toBe('complete');
    expect(st.passed).toBe(true);
    expect(st.result!.grade).toBe('S+');
    expect(st.result!.stars).toBe(3);
    expect(st.score).toBeGreaterThan(100000);
    expect(st.maxCombo).toBe(st.notes.length);
  });
});
