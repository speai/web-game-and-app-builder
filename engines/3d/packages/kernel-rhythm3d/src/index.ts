// rhythm3d（立体音轨 · Beat Lane）纯逻辑内核：
// 三轨音符落线点击判定（perfect / great / good / miss，±48 / 96 / 144ms 基准窗口 × 严苛度）、
// 连击倍率得分、金音符、加权准确率、S+..D 评级与 0–3 星；
// 三模式：stage（曲目挑战 · 整曲内置谱面）/ daily（每日曲目 · 日期哈希定曲定谱）/ endless（90 秒无尽冲分 · 渐进密度 + 命数）；
// 音频偏移校准 offsetMs（判定时刻 = 播放时间 + offsetMs）、自动托管 autoPlay 与一键结算 autoFinishRhythm。
// 零时钟 / 零随机（全部使用注入时间与 FNV-1a 哈希 + mulberry32 确定性伪随机），保证判定公平、可复现。

import { GENERATED_CHARTS } from './charts.generated.js';

export const LANE_COUNT = 3;
export const RHYTHM_MODES = ['stage', 'daily', 'endless'] as const;
export type RhythmMode = (typeof RHYTHM_MODES)[number];

export const SONG_IDS = ['neon-pulse', 'cyber-drift', 'starlight-rush'] as const;
export type SongId = (typeof SONG_IDS)[number];
export type StageTheme = 'neon' | 'cyber' | 'cosmic';

export interface SongMeta {
  id: SongId;
  title: string;
  titleEn: string;
  bpm: number;
  bars: number;
  durationMs: number;
  theme: StageTheme;
  difficulty: 1 | 2 | 3 | 4 | 5;
  starsLabel: string;
  color: string;
  color2: string;
}

const SONG_META: Record<SongId, Omit<SongMeta, 'bpm' | 'bars' | 'durationMs'>> = {
  'neon-pulse': {
    id: 'neon-pulse',
    title: '霓虹脉冲',
    titleEn: 'Neon Pulse',
    theme: 'neon',
    difficulty: 2,
    starsLabel: '★★☆',
    color: '#ff3df2',
    color2: '#23e6ff',
  },
  'cyber-drift': {
    id: 'cyber-drift',
    title: '赛博漂移',
    titleEn: 'Cyber Drift',
    theme: 'cyber',
    difficulty: 3,
    starsLabel: '★★★',
    color: '#ff8a2a',
    color2: '#ff2f7e',
  },
  'starlight-rush': {
    id: 'starlight-rush',
    title: '星光疾驰',
    titleEn: 'Starlight Rush',
    theme: 'cosmic',
    difficulty: 4,
    starsLabel: '★★★★',
    color: '#8a7dff',
    color2: '#4ff2ff',
  },
};

export const SONGS: readonly SongMeta[] = SONG_IDS.map((id) => {
  const g = GENERATED_CHARTS[id]!;
  return { ...SONG_META[id], bpm: g.bpm, bars: g.bars, durationMs: g.durationMs };
});

export function getSong(id: SongId): SongMeta {
  const found = SONGS.find((s) => s.id === id);
  if (!found) throw new Error(`unknown rhythm3d song: ${id}`);
  return found;
}

export function songIndexOf(id: SongId): number {
  return SONG_IDS.indexOf(id);
}

// -------------------------------------------------------------------------- 判定与计分常量

export const JUDGE_PRESETS = { strict: 0.8, normal: 1, relaxed: 1.25 } as const;
export type JudgePreset = keyof typeof JUDGE_PRESETS;
export const JUDGE_PRESET_LIST: readonly JudgePreset[] = ['strict', 'normal', 'relaxed'];

/** 基准判定窗口（毫秒，normal 档）：|Δt| ≤ 对应值。 */
export const BASE_WINDOW_MS = { perfect: 48, great: 96, good: 144 } as const;

export const SCORE_PERFECT = 1000;
export const SCORE_GREAT = 700;
export const SCORE_GOOD = 400;
export const GOLD_BONUS = 500;
export const COMBO_CAP = 50;
export const COMBO_STEP = 0.01;
export const ACC_WEIGHT = { perfect: 1, great: 0.7, good: 0.4, miss: 0 } as const;

export const SPEED_OPTIONS = [1, 2, 3, 4] as const;
export const NOTE_BASE_TRAVEL_MS = 1800;
export const COUNTDOWN_MS = 3000;
export const END_PAD_MS = 600;
export const ENDLESS_MS = 90000;
export const DEFAULT_ENDLESS_SONG: SongId = 'cyber-drift';
export const MIN_SAME_LANE_GAP_MS = 150;
export const OFFSET_LIMIT_MS = 200;

export function noteTravelMs(speed: number): number {
  const s = Math.min(4, Math.max(1, Math.round(speed)));
  return Math.round(NOTE_BASE_TRAVEL_MS / s);
}

export function judgeScale(preset: JudgePreset): number {
  return JUDGE_PRESETS[preset] ?? 1;
}

export function resolveWindow(preset: JudgePreset): { perfect: number; great: number; good: number } {
  const s = judgeScale(preset);
  return {
    perfect: Math.round(BASE_WINDOW_MS.perfect * s),
    great: Math.round(BASE_WINDOW_MS.great * s),
    good: Math.round(BASE_WINDOW_MS.good * s),
  };
}

export type Judgment = 'perfect' | 'great' | 'good' | 'miss';
export type Grade = 'S+' | 'S' | 'A' | 'B' | 'C' | 'D';
export const GRADE_ORDER: readonly Grade[] = ['D', 'C', 'B', 'A', 'S', 'S+'];

export function gradeFor(accuracy: number, misses: number, passed: boolean): Grade {
  if (!passed) return accuracy >= 0.78 ? 'B' : accuracy >= 0.6 ? 'C' : 'D';
  if (accuracy >= 0.98 && misses === 0) return 'S+';
  if (accuracy >= 0.95) return 'S';
  if (accuracy >= 0.88) return 'A';
  if (accuracy >= 0.78) return 'B';
  if (accuracy >= 0.6) return 'C';
  return 'D';
}

export function starsFor(grade: Grade, passed: boolean): 0 | 1 | 2 | 3 {
  if (!passed) return 0;
  if (grade === 'S+' || grade === 'S') return 3;
  if (grade === 'A') return 2;
  if (grade === 'B') return 1;
  return 0;
}

// -------------------------------------------------------------------------- 源谱面（与 BGM 同源）

export interface RawNote {
  lane: number;
  timeMs: number;
  gold: boolean;
}

function parseGenerated(id: SongId): RawNote[] {
  const g = GENERATED_CHARTS[id];
  if (!g) return [];
  return g.notes.map(([lane, timeMs, gold]) => ({ lane, timeMs, gold: gold === 1 }));
}

export const STAGE_CHARTS: Record<SongId, readonly RawNote[]> = {
  'neon-pulse': parseGenerated('neon-pulse'),
  'cyber-drift': parseGenerated('cyber-drift'),
  'starlight-rush': parseGenerated('starlight-rush'),
};

export interface ChartStats {
  notes: number;
  gold: number;
  lanes: [number, number, number];
  firstMs: number;
  lastMs: number;
  maxNps: number;
}

export function chartStats(notes: readonly RawNote[]): ChartStats {
  const lanes: [number, number, number] = [0, 0, 0];
  let gold = 0;
  let maxNps = 0;
  let j = 0;
  for (let i = 0; i < notes.length; i += 1) {
    const n = notes[i]!;
    if (n.lane >= 0 && n.lane < 3) lanes[n.lane]! += 1;
    if (n.gold) gold += 1;
    while (j < i && notes[j]!.timeMs <= n.timeMs - 1000) j += 1;
    maxNps = Math.max(maxNps, i - j + 1);
  }
  return {
    notes: notes.length,
    gold,
    lanes,
    firstMs: notes[0]?.timeMs ?? 0,
    lastMs: notes[notes.length - 1]?.timeMs ?? 0,
    maxNps,
  };
}

export function stageChartStats(id: SongId): ChartStats {
  return chartStats(STAGE_CHARTS[id]);
}

// -------------------------------------------------------------------------- 每日曲目

function fnv1a(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 本地日期键 YYYY-MM-DD（由调用方注入 Date）。 */
export function localDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export interface DailyInfo {
  dateKey: string;
  songId: SongId;
  seed: number;
  song: SongMeta;
}

export function dailySeed(dateKey: string): number {
  return fnv1a(`rhythm3d:seed:${dateKey}`);
}

export function dailySongId(dateKey: string): SongId {
  const h = fnv1a(`rhythm3d:song:${dateKey}`);
  return SONG_IDS[h % SONG_IDS.length]!;
}

export function dailyInfo(dateKey: string): DailyInfo {
  const songId = dailySongId(dateKey);
  return { dateKey, songId, seed: dailySeed(dateKey), song: getSong(songId) };
}

// -------------------------------------------------------------------------- 程序化谱面（daily / endless）

/** 16 分格（每小节 16 格）节奏型库。 */
export const RHYTHM_PATTERNS: readonly (readonly number[])[] = [
  [0, 2, 4, 6, 8, 10, 12, 14], // 0 均匀 8 分
  [0, 2, 4, 6, 8, 10, 12, 14, 15], // 1 8 分 + 尾 16 分
  [0, 2, 4, 6, 7, 8, 10, 12, 14], // 2 切分
  [0, 2, 3, 4, 6, 8, 10, 11, 12, 14], // 3 16 分加花
  [0, 1, 2, 4, 6, 8, 9, 10, 12, 14, 15], // 4 密集 16 分
  [0, 4, 8, 12], // 5 四分（稀疏）
  [0, 2, 4, 8, 10, 12], // 6 双拍
];

function pickLane(rng: () => number, lastLaneTime: number[], lastLane: number, tMs: number): number {
  const order = [0, 1, 2];
  for (let i = 2; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = order[i]!;
    order[i] = order[j]!;
    order[j] = tmp;
  }
  let fallback = order[0]!;
  let fallbackGap = -Infinity;
  for (const lane of order) {
    const gap = tMs - lastLaneTime[lane]!;
    if (gap > fallbackGap) {
      fallback = lane;
      fallbackGap = gap;
    }
    if (gap < MIN_SAME_LANE_GAP_MS) continue;
    if (lane === lastLane && rng() < 0.72) continue;
    return lane;
  }
  return fallback;
}

function buildPatternChart(song: SongMeta, seed: number, startBar: number, endMs: number, tierAt: (frac: number) => number[], maxTier: number): RawNote[] {
  const beat = 60000 / song.bpm;
  const step = beat / 4;
  const rng = mulberry32(seed);
  const notes: RawNote[] = [];
  const lastLaneTime = [-1e9, -1e9, -1e9];
  let lastLane = -1;
  const lastMs = endMs - 400;
  for (let bar = startBar; bar * 4 * beat < lastMs; bar += 1) {
    const barMs = bar * 4 * beat;
    const frac = Math.min(1, Math.max(0, barMs / endMs));
    const tier = Math.min(maxTier, Math.floor(frac * (maxTier + 0.999)));
    const choices = tierAt(frac);
    const patIdx = choices[Math.floor(rng() * choices.length)] ?? 0;
    const pattern = RHYTHM_PATTERNS[Math.min(RHYTHM_PATTERNS.length - 1, patIdx + (tier >= 3 ? 0 : 0))]!;
    for (const slot of pattern) {
      const tMs = Math.round(barMs + slot * step);
      if (tMs > lastMs) continue;
      const lane = pickLane(rng, lastLaneTime, lastLane, tMs);
      lastLaneTime[lane] = tMs;
      lastLane = lane;
      const gold = slot === 0 && bar % 4 === 0;
      notes.push({ lane, timeMs: tMs, gold });
    }
  }
  return notes;
}

/** 每日曲目谱面：整曲、随段落渐进加密（前 2 小节留白）。确定性：同一 dateKey → 同一谱面。 */
export function generateDailyChart(song: SongMeta, seed: number): RawNote[] {
  return buildPatternChart(song, seed, 2, song.durationMs, (frac) => {
    if (frac < 0.25) return [5, 6, 0];
    if (frac < 0.45) return [0, 6, 2];
    if (frac < 0.7) return [2, 0, 1];
    if (frac < 0.88) return [1, 3, 2];
    return [3, 4];
  }, 4);
}

/** 无尽模式谱面：固定 90 秒、由疏到密（每 15 秒升一档）。确定性：同一 seed → 同一谱面。 */
export function generateEndlessChart(song: SongMeta, seed: number): RawNote[] {
  return buildPatternChart(song, seed, 1, ENDLESS_MS, (frac) => {
    if (frac < 0.16) return [5, 6];
    if (frac < 0.33) return [0, 6];
    if (frac < 0.5) return [0, 2];
    if (frac < 0.67) return [2, 1];
    if (frac < 0.84) return [1, 3];
    return [3, 4];
  }, 5);
}

// -------------------------------------------------------------------------- 状态

export interface RhythmOptions {
  /** 音符流速 1–4（越大越快落下，NOTE_BASE_TRAVEL_MS / speed）。 */
  speed: number;
  /** 判定严苛度：strict 0.8× / normal 1× / relaxed 1.25×。 */
  judge: JudgePreset;
  /** 无尽模式命数：3 / 5 / 0（0 = 不设限）。stage / daily 不扣命。 */
  lives: number;
  /** 触觉反馈（命中 / 漏击震动）。 */
  haptics: boolean;
  /** 音频偏移校准（毫秒，-200..200）：判定时刻 = 播放时间 + offsetMs。 */
  offsetMs: number;
}

export const DEFAULT_RHYTHM_OPTIONS: RhythmOptions = {
  speed: 2,
  judge: 'normal',
  lives: 3,
  haptics: true,
  offsetMs: 0,
};

export interface ChartNote extends RawNote {
  id: number;
  judged: boolean;
  result: Judgment | null;
  deltaMs: number;
}

export interface RhythmCounts {
  perfect: number;
  great: number;
  good: number;
  miss: number;
  empty: number;
  goldHit: number;
  goldTotal: number;
}

export type RhythmEndReason = 'complete' | 'lives' | 'quit' | 'skip';

export interface RhythmResult {
  mode: RhythmMode;
  songId: SongId;
  dateKey: string;
  chartSeed: number;
  won: boolean;
  quit: boolean;
  passed: boolean;
  reason: RhythmEndReason;
  score: number;
  accuracy: number;
  maxCombo: number;
  grade: Grade;
  stars: 0 | 1 | 2 | 3;
  counts: RhythmCounts;
  totalNotes: number;
  durationMs: number;
  playedMs: number;
}

export type RhythmEvent =
  | { type: 'hit'; lane: number; noteId: number; timeMs: number; deltaMs: number; judgment: 'perfect' | 'great' | 'good'; gold: boolean; combo: number; gain: number; score: number }
  | { type: 'miss'; lane: number; noteId: number; timeMs: number; gold: boolean; livesLeft: number }
  | { type: 'empty'; lane: number; timeMs: number }
  | { type: 'end'; result: RhythmResult };

export interface RhythmState {
  mode: RhythmMode;
  songId: SongId;
  song: SongMeta;
  dateKey: string;
  chartSeed: number;
  bpm: number;
  durationMs: number;
  finishAtMs: number;
  phase: 'ready' | 'playing' | 'ended';
  timeMs: number;
  options: RhythmOptions;
  /** 判定窗口（毫秒）：perfect / great / good 三档。 */
  timing: { perfect: number; great: number; good: number };
  notes: ChartNote[];
  /** 每条轨道的未判定音符指针（指向 laneNotes[lane][pointer]）。 */
  laneNotes: [number[], number[], number[]];
  lanePointer: [number, number, number];
  combo: number;
  maxCombo: number;
  score: number;
  weightSum: number;
  judged: number;
  accuracy: number;
  counts: RhythmCounts;
  goldTotal: number;
  livesLeft: number;
  livesMax: number;
  autoPlay: boolean;
  ended: boolean;
  quit: boolean;
  passed: boolean;
  reason: RhythmEndReason | null;
  result: RhythmResult | null;
  events: RhythmEvent[];
}

export interface CreateRhythmArgs {
  mode: RhythmMode;
  options?: Partial<RhythmOptions>;
  songId?: SongId;
  dateKey?: string;
  seed?: number;
  autoPlay?: boolean;
}

function normalizeOptions(input?: Partial<RhythmOptions>): RhythmOptions {
  const o = { ...DEFAULT_RHYTHM_OPTIONS, ...(input ?? {}) };
  const speed = Math.min(4, Math.max(1, Math.round(Number.isFinite(o.speed) ? o.speed : 2)));
  const judge: JudgePreset = o.judge === 'strict' || o.judge === 'relaxed' ? o.judge : 'normal';
  const lives = o.lives === 0 ? 0 : o.lives >= 4 ? 5 : 3;
  const offsetMs = Math.min(OFFSET_LIMIT_MS, Math.max(-OFFSET_LIMIT_MS, Math.round(Number.isFinite(o.offsetMs) ? o.offsetMs : 0)));
  return { speed, judge, lives, haptics: o.haptics !== false, offsetMs };
}

function buildState(args: CreateRhythmArgs): RhythmState {
  const options = normalizeOptions(args.options);
  const timing = resolveWindow(options.judge);
  let songId: SongId;
  let dateKey = args.dateKey ?? '2026-01-01';
  let chartSeed = args.seed ?? 1;
  let raw: RawNote[];
  let durationMs: number;
  let livesMax = 0;

  if (args.mode === 'daily') {
    const info = dailyInfo(dateKey);
    songId = info.songId;
    chartSeed = info.seed;
    const song = info.song;
    raw = generateDailyChart(song, chartSeed);
    durationMs = song.durationMs;
  } else if (args.mode === 'endless') {
    songId = args.songId ?? DEFAULT_ENDLESS_SONG;
    const song = getSong(songId);
    chartSeed = args.seed ?? 0x3d7a1;
    raw = generateEndlessChart(song, chartSeed);
    durationMs = Math.min(ENDLESS_MS, song.durationMs * 2);
    livesMax = options.lives;
  } else {
    songId = args.songId ?? 'neon-pulse';
    raw = [...STAGE_CHARTS[songId]];
    durationMs = getSong(songId).durationMs;
  }

  const song = getSong(songId);
  const notes: ChartNote[] = raw
    .filter((n) => n.lane >= 0 && n.lane < 3 && n.timeMs >= 0 && n.timeMs <= durationMs)
    .map((n, i) => ({ id: i, lane: n.lane, timeMs: n.timeMs, gold: n.gold, judged: false, result: null, deltaMs: 0 }));
  notes.sort((a, b) => a.timeMs - b.timeMs || a.lane - b.lane || a.id - b.id);
  notes.forEach((n, i) => {
    n.id = i;
  });
  const laneNotes: [number[], number[], number[]] = [[], [], []];
  for (const n of notes) laneNotes[n.lane]!.push(n.id);
  const lastNoteMs = notes.length > 0 ? notes[notes.length - 1]!.timeMs : 0;
  return {
    mode: args.mode,
    songId,
    song,
    dateKey,
    chartSeed,
    bpm: song.bpm,
    durationMs,
    finishAtMs: Math.max(durationMs, lastNoteMs) + END_PAD_MS,
    phase: 'ready',
    timeMs: 0,
    options,
    timing,
    notes,
    laneNotes,
    lanePointer: [0, 0, 0],
    combo: 0,
    maxCombo: 0,
    score: 0,
    weightSum: 0,
    judged: 0,
    accuracy: 0,
    counts: { perfect: 0, great: 0, good: 0, miss: 0, empty: 0, goldHit: 0, goldTotal: notes.filter((n) => n.gold).length },
    goldTotal: notes.filter((n) => n.gold).length,
    livesLeft: livesMax,
    livesMax,
    autoPlay: args.autoPlay === true,
    ended: false,
    quit: false,
    passed: false,
    reason: null,
    result: null,
    events: [],
  };
}

export function createRhythmState(args: CreateRhythmArgs): RhythmState {
  return buildState(args);
}

export function startRhythm(st: RhythmState): RhythmState {
  if (st.phase === 'ready') st.phase = 'playing';
  return st;
}

export function drainRhythmEvents(st: RhythmState): RhythmEvent[] {
  if (st.events.length === 0) return [];
  const out = st.events;
  st.events = [];
  return out;
}

function refreshAccuracy(st: RhythmState): void {
  st.accuracy = st.judged > 0 ? st.weightSum / st.judged : 0;
}

function comboMult(combo: number): number {
  return 1 + Math.min(COMBO_CAP, Math.max(0, combo)) * COMBO_STEP;
}

function advancePointer(st: RhythmState, lane: number): void {
  const list = st.laneNotes[lane]!;
  let p = st.lanePointer[lane]!;
  while (p < list.length && st.notes[list[p]!]!.judged) p += 1;
  st.lanePointer[lane] = p;
}

function allJudged(st: RhythmState): boolean {
  return st.judged >= st.notes.length;
}

function finalize(st: RhythmState, reason: RhythmEndReason, passed: boolean): RhythmResult {
  const total = st.notes.length;
  const accuracy = total > 0 ? st.weightSum / total : 0;
  const grade = gradeFor(accuracy, st.counts.miss, passed);
  const stars = starsFor(grade, passed);
  st.accuracy = accuracy;
  st.passed = passed;
  st.ended = true;
  st.phase = 'ended';
  st.reason = reason;
  const result: RhythmResult = {
    mode: st.mode,
    songId: st.songId,
    dateKey: st.dateKey,
    chartSeed: st.chartSeed,
    won: passed && reason !== 'quit',
    quit: reason === 'quit',
    passed,
    reason,
    score: st.score,
    accuracy,
    maxCombo: st.maxCombo,
    grade,
    stars,
    counts: { ...st.counts },
    totalNotes: total,
    durationMs: st.durationMs,
    playedMs: Math.min(st.finishAtMs, st.timeMs),
  };
  st.result = result;
  st.events.push({ type: 'end', result });
  return result;
}

function missNote(st: RhythmState, note: ChartNote, deltaMs: number): boolean {
  if (note.judged) return false;
  note.judged = true;
  note.result = 'miss';
  note.deltaMs = deltaMs;
  st.counts.miss += 1;
  st.judged += 1;
  st.combo = 0;
  refreshAccuracy(st);
  if (st.livesMax > 0) st.livesLeft = Math.max(0, st.livesLeft - 1);
  st.events.push({ type: 'miss', lane: note.lane, noteId: note.id, timeMs: note.timeMs, gold: note.gold, livesLeft: st.livesLeft });
  if (st.livesMax > 0 && st.livesLeft <= 0) {
    finalize(st, 'lives', false);
    return true;
  }
  return false;
}

function hitNote(st: RhythmState, note: ChartNote, deltaMs: number, judgment: 'perfect' | 'great' | 'good'): number {
  note.judged = true;
  note.result = judgment;
  note.deltaMs = deltaMs;
  st.combo += 1;
  st.maxCombo = Math.max(st.maxCombo, st.combo);
  const base = judgment === 'perfect' ? SCORE_PERFECT : judgment === 'great' ? SCORE_GREAT : SCORE_GOOD;
  const gain = Math.round((base + (note.gold ? GOLD_BONUS : 0)) * comboMult(st.combo - 1));
  st.score += gain;
  st.weightSum += ACC_WEIGHT[judgment];
  st.judged += 1;
  st.counts[judgment] += 1;
  if (note.gold) st.counts.goldHit += 1;
  refreshAccuracy(st);
  st.events.push({ type: 'hit', lane: note.lane, noteId: note.id, timeMs: note.timeMs, deltaMs, judgment, gold: note.gold, combo: st.combo, gain, score: st.score });
  return gain;
}

/** 推进时钟（毫秒，曲目播放时间）。自动 miss 超窗音符、托管命中；到达曲尾自动结算。 */
export function stepRhythm(st: RhythmState, timeMs: number): RhythmState {
  if (st.phase !== 'playing') return st;
  st.timeMs = timeMs;
  const jt = timeMs + st.options.offsetMs;
  if (st.autoPlay) {
    for (let lane = 0; lane < LANE_COUNT; lane += 1) {
      for (;;) {
        advancePointer(st, lane);
        const list = st.laneNotes[lane]!;
        const p = st.lanePointer[lane]!;
        if (p >= list.length) break;
        const note = st.notes[list[p]!]!;
        if (jt < note.timeMs) break;
        const delta = note.timeMs - jt;
        hitNote(st, note, Math.round(delta), 'perfect');
        advancePointer(st, lane);
      }
    }
    if (st.ended) return st;
  }
  for (let lane = 0; lane < LANE_COUNT; lane += 1) {
    for (;;) {
      advancePointer(st, lane);
      const list = st.laneNotes[lane]!;
      const p = st.lanePointer[lane]!;
      if (p >= list.length) break;
      const note = st.notes[list[p]!]!;
      if (jt - note.timeMs > st.timing.good) {
        const ended = missNote(st, note, Math.round(note.timeMs - jt));
        advancePointer(st, lane);
        if (ended) return st;
      } else break;
    }
  }
  if (timeMs >= st.finishAtMs && (allJudged(st) || timeMs >= st.finishAtMs + 1500)) {
    if (!allJudged(st)) {
      for (const note of st.notes) {
        if (!note.judged) {
          const ended = missNote(st, note, Math.round(note.timeMs - jt));
          if (ended) return st;
        }
      }
    }
    finalize(st, 'complete', true);
  }
  return st;
}

/** 在当前时间点击某条轨道（0 左 / 1 中 / 2 右）。命中窗口内最近未判定音符，否则记为空拍。 */
export function tapRhythm(st: RhythmState, lane: number, atMs?: number): Judgment | 'empty' {
  if (st.phase !== 'playing' || st.ended) return 'empty';
  if (lane < 0 || lane >= LANE_COUNT) return 'empty';
  if (typeof atMs === 'number') st.timeMs = Math.max(st.timeMs, atMs);
  const jt = st.timeMs + st.options.offsetMs;
  advancePointer(st, lane);
  const list = st.laneNotes[lane]!;
  const p = st.lanePointer[lane]!;
  if (p < list.length) {
    const note = st.notes[list[p]!]!;
    const delta = jt - note.timeMs;
    const ad = Math.abs(delta);
    if (ad <= st.timing.good) {
      const judgment: 'perfect' | 'great' | 'good' = ad <= st.timing.perfect ? 'perfect' : ad <= st.timing.great ? 'great' : 'good';
      hitNote(st, note, Math.round(delta), judgment);
      advancePointer(st, lane);
      return judgment;
    }
  }
  st.counts.empty += 1;
  st.combo = 0;
  st.events.push({ type: 'empty', lane, timeMs: st.timeMs });
  return 'empty';
}

/** 托管（自动完美命中）。 */
export function setAutoPlay(st: RhythmState, on: boolean): RhythmState {
  st.autoPlay = on;
  return st;
}

/** 提前结束（退出）：按当前成绩判定 passed=false。 */
export function quitRhythm(st: RhythmState): RhythmResult {
  if (st.result) return st.result;
  return finalize(st, 'quit', false);
}

/** 调试 / 演示：自动完美打完余下所有音符并结算（passed=true，评级按真实命中记录）。 */
export function autoFinishRhythm(st: RhythmState): RhythmResult {
  if (st.result) return st.result;
  if (st.phase === 'ready') st.phase = 'playing';
  for (const note of st.notes) {
    if (note.judged) continue;
    for (let lane = 0; lane < LANE_COUNT; lane += 1) advancePointer(st, lane);
    hitNote(st, note, 0, 'perfect');
  }
  for (let lane = 0; lane < LANE_COUNT; lane += 1) advancePointer(st, lane);
  st.timeMs = st.finishAtMs;
  return finalize(st, 'skip', true);
}

/** 当前实时评级（未结束时的暂定值）。 */
export function provisionalGrade(st: RhythmState): { grade: Grade; stars: 0 | 1 | 2 | 3 } {
  const acc = st.notes.length > 0 ? st.weightSum / st.notes.length : 0;
  const grade = gradeFor(acc, st.counts.miss, true);
  return { grade, stars: starsFor(grade, true) };
}

/** 判定评级说明（供 UI 显示）。 */
export function judgeLabel(j: Judgment): string {
  return j === 'perfect' ? '完美' : j === 'great' ? '很棒' : j === 'good' ? '不错' : '漏击';
}

/** 节拍相位：当前时间位于第几拍（从 0 开始，可为小数）。 */
export function beatPhase(st: { bpm: number }, timeMs: number): number {
  return (timeMs * st.bpm) / 60000;
}
