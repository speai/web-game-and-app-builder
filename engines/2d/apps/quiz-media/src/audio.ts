/**
 * 声画猜谜 12 段原创听音旋律（纯 WebAudio 合成，无音频文件、无版权曲目）。
 * 每段 4–9 个音符/音效，用音高、节奏和音色勾勒出对应事物的“声音剪影”。
 */
export interface MotifTone {
  freq: number;
  durMs: number;
  type: 'sine' | 'triangle' | 'square' | 'sawtooth';
  gain: number;
  delay: number;
  slideTo?: number;
}

type Cue = MotifTone;

function seq(notes: Array<[freq: number, durMs: number, type: MotifTone['type'], gain: number, delay: number, slideTo?: number]>): Cue[] {
  return notes.map(([freq, durMs, type, gain, delay, slideTo]) =>
    slideTo === undefined ? { freq, durMs, type, gain, delay } : { freq, durMs, type, gain, delay, slideTo },
  );
}

const N = {
  A4: 440,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  G5: 783.99,
  A5: 880,
  C6: 1046.5,
  E6: 1318.5,
  G6: 1567.98,
  A6: 1760,
  C7: 2093,
};

export const QUIZ_MEDIA_MOTIFS: Record<string, MotifTone[]> = {
  birdsong: seq([
    [N.E6, 80, 'sine', 0.3, 0],
    [N.G6, 80, 'sine', 0.3, 100],
    [N.E6, 65, 'sine', 0.26, 200],
    [N.A6, 80, 'sine', 0.24, 360],
    [N.G6, 70, 'sine', 0.24, 460],
    [N.E6, 110, 'sine', 0.28, 560],
  ]),
  frog: seq([
    [185, 95, 'triangle', 0.55, 0, 125],
    [165, 95, 'triangle', 0.55, 135, 115],
    [185, 95, 'triangle', 0.5, 430, 125],
    [165, 95, 'triangle', 0.5, 565, 115],
    [185, 95, 'triangle', 0.45, 850, 125],
  ]),
  bee: seq([
    [190, 90, 'sawtooth', 0.1, 0, 220],
    [220, 90, 'sawtooth', 0.1, 95, 190],
    [190, 90, 'sawtooth', 0.1, 190, 220],
    [220, 90, 'sawtooth', 0.1, 285, 190],
    [190, 90, 'sawtooth', 0.1, 380, 220],
    [220, 90, 'sawtooth', 0.1, 475, 190],
    [190, 110, 'sawtooth', 0.09, 570, 210],
  ]),
  rain: seq([
    [N.D5, 150, 'sine', 0.24, 0],
    [N.C5, 120, 'sine', 0.2, 170],
    [N.A4, 170, 'sine', 0.22, 330],
    [N.D5, 100, 'sine', 0.15, 520],
    [N.C5, 160, 'sine', 0.2, 650],
    [N.A4, 190, 'sine', 0.2, 840],
  ]),
  bikebell: seq([
    [N.G6, 120, 'sine', 0.28, 0],
    [N.C7, 180, 'sine', 0.24, 25],
    [N.G6, 110, 'sine', 0.24, 230],
    [N.C7, 220, 'sine', 0.22, 255],
    [N.G6, 200, 'triangle', 0.12, 260],
  ]),
  train: seq([
    [370, 330, 'triangle', 0.3, 0, 530],
    [523, 480, 'triangle', 0.26, 280],
    [440, 300, 'triangle', 0.26, 820, 340],
    [130, 90, 'square', 0.08, 1160],
    [110, 90, 'square', 0.08, 1260],
    [130, 90, 'square', 0.07, 1360],
  ]),
  alarmclock: seq([
    [N.A5, 70, 'square', 0.12, 0],
    [N.A5, 70, 'square', 0.12, 95],
    [N.A5, 70, 'square', 0.12, 190],
    [N.A5, 70, 'square', 0.12, 285],
    [N.A5, 70, 'square', 0.11, 430],
    [N.A5, 70, 'square', 0.11, 525],
    [N.A5, 110, 'square', 0.12, 620],
  ]),
  doorbell: seq([
    [N.E5, 260, 'sine', 0.34, 0],
    [N.C5, 420, 'sine', 0.32, 300],
    [N.E5, 180, 'triangle', 0.1, 0],
    [N.C5, 260, 'triangle', 0.09, 300],
  ]),
  starchime: seq([
    [N.C6, 260, 'sine', 0.24, 0],
    [N.E6, 280, 'sine', 0.2, 120],
    [N.G6, 320, 'sine', 0.18, 250],
    [N.C7, 520, 'sine', 0.15, 390],
    [N.E6, 360, 'sine', 0.1, 450],
  ]),
  whale: seq([
    [110, 620, 'sine', 0.46, 0, 150],
    [147, 520, 'sine', 0.36, 580, 98],
    [131, 720, 'sine', 0.3, 1080, 88],
  ]),
  musicbox: seq([
    [N.C5, 220, 'triangle', 0.26, 0],
    [N.E5, 220, 'triangle', 0.24, 210],
    [N.G5, 220, 'triangle', 0.22, 420],
    [N.C6, 260, 'triangle', 0.22, 630],
    [N.E6, 220, 'triangle', 0.18, 880],
    [N.C6, 360, 'triangle', 0.2, 1090],
    [N.E5, 480, 'triangle', 0.16, 1240],
  ]),
  comet: seq([
    [N.C7, 380, 'triangle', 0.22, 0, 520],
    [N.G6, 460, 'triangle', 0.16, 130, 392],
    [N.C6, 520, 'sine', 0.14, 330, 262],
    [N.E6, 180, 'sine', 0.08, 40],
  ]),
};

export function motifDurationMs(motif: string | undefined): number {
  if (!motif) return 800;
  const tones = QUIZ_MEDIA_MOTIFS[motif];
  if (!tones || tones.length === 0) return 800;
  return Math.max(...tones.map((t) => t.delay + t.durMs));
}