// 音频驱动接口：Noop（测试 / 无音频环境）与 WebAudio（真实浏览器，首次手势后 unlock，合成兜底）。

import type { AudioCue } from './cues.js';

export interface CuePlayOptions {
  volume?: number;
  /** 音高倍率（合成兜底时使用） */
  pitch?: number;
}

export interface MusicPlayOptions {
  /** 可选音频文件 URL；不传时使用内置合成循环 */
  url?: string;
  loop?: boolean;
  volume?: number;
}

export interface AudioDriver {
  readonly name: string;
  readonly unlocked: boolean;
  unlock(): Promise<boolean>;
  playCue(cue: AudioCue, options?: CuePlayOptions): void;
  playMusic(id: string, options?: MusicPlayOptions): void;
  stopMusic(): void;
  setMusicVolume(volume: number): void;
  setSfxVolume(volume: number): void;
  setMuted(muted: boolean): void;
  dispose(): void;
}

export class NoopAudioDriver implements AudioDriver {
  readonly name = 'noop';
  unlocked = false;
  readonly calls: string[] = [];

  async unlock(): Promise<boolean> {
    this.unlocked = true;
    this.calls.push('unlock');
    return true;
  }

  playCue(cue: AudioCue): void {
    this.calls.push(`cue:${cue}`);
  }

  playMusic(id: string): void {
    this.calls.push(`music:${id}`);
  }

  stopMusic(): void {
    this.calls.push('stopMusic');
  }

  setMusicVolume(volume: number): void {
    this.calls.push(`musicVolume:${volume.toFixed(3)}`);
  }

  setSfxVolume(volume: number): void {
    this.calls.push(`sfxVolume:${volume.toFixed(3)}`);
  }

  setMuted(muted: boolean): void {
    this.calls.push(`muted:${muted}`);
  }

  dispose(): void {
    this.calls.push('dispose');
  }
}

type AudioContextCtor = new () => AudioContext;

function findAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** 合成兜底参数：按 cue 类别给一个短促音色（没有音效包时不至于静音） */
export function synthToneForCue(cue: AudioCue): { frequency: number; durationMs: number; type: OscillatorType; gain: number } {
  if (cue.startsWith('ui.countdown')) return { frequency: 520, durationMs: 110, type: 'sine', gain: 0.18 };
  if (cue === 'ui.go' || cue === 'sport.whistle') return { frequency: 880, durationMs: 180, type: 'square', gain: 0.12 };
  if (cue === 'ui.error' || cue === 'game.hurt' || cue === 'beat.miss') return { frequency: 170, durationMs: 180, type: 'sawtooth', gain: 0.16 };
  if (cue === 'ui.win' || cue === 'sport.crowd-cheer' || cue === 'game.powerup' || cue === 'sport.strike') return { frequency: 740, durationMs: 260, type: 'triangle', gain: 0.18 };
  if (cue === 'ui.lose' || cue === 'game.combo-break' || cue === 'obj.explosion') return { frequency: 130, durationMs: 240, type: 'sawtooth', gain: 0.16 };
  if (cue.startsWith('beat.')) return { frequency: 620, durationMs: 90, type: 'sine', gain: 0.16 };
  if (cue.startsWith('obj.')) return { frequency: 320, durationMs: 120, type: 'triangle', gain: 0.15 };
  return { frequency: 540, durationMs: 90, type: 'sine', gain: 0.14 };
}

/** WebAudio 驱动骨架：首次手势后创建 / 恢复 AudioContext；未解锁前 play* 全部忽略；无 AudioContext 的环境自动退化为 no-op */
export class WebAudioDriver implements AudioDriver {
  readonly name = 'webaudio';
  private readonly factory: AudioContextCtor | null;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicOsc: OscillatorNode | null = null;
  private musicNodeGain: GainNode | null = null;
  private muted = false;
  private musicVolume = 0.7;
  private sfxVolume = 0.8;
  private currentMusicId: string | null = null;
  private unlockedState = false;
  private disposed = false;

  constructor(factory?: AudioContextCtor | null) {
    this.factory = factory === undefined ? findAudioContextCtor() : factory;
  }

  get unlocked(): boolean {
    return this.unlockedState;
  }

  get currentMusic(): string | null {
    return this.currentMusicId;
  }

  async unlock(): Promise<boolean> {
    if (this.disposed) return false;
    if (!this.ctx) {
      if (!this.factory) return false;
      try {
        this.ctx = new this.factory();
        this.masterGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this.applyGains();
      } catch {
        this.ctx = null;
        return false;
      }
    }
    try {
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      this.unlockedState = true;
      return true;
    } catch {
      return false;
    }
  }

  private applyGains(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicVolume, t, 0.03);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, t, 0.02);
  }

  playCue(cue: AudioCue, options: CuePlayOptions = {}): void {
    if (this.disposed || !this.unlockedState || !this.ctx || !this.sfxGain) return;
    const tone = synthToneForCue(cue);
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime;
      const durationSec = tone.durationMs / 1000;
      const peak = Math.max(0.0001, tone.gain * (options.volume ?? 1));
      osc.type = tone.type;
      osc.frequency.setValueAtTime(tone.frequency * (options.pitch ?? 1), now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
    } catch {
      // 音频节点创建失败不影响游戏
    }
  }

  playMusic(id: string, options: MusicPlayOptions = {}): void {
    this.currentMusicId = id;
    if (this.disposed || !this.unlockedState || !this.ctx || !this.musicGain) return;
    this.stopSynthMusic();
    // 0.2.0 骨架：先使用低频合成铺底；真实 BGM 文件（AudioBuffer / <audio>）在 0.5.0 接入
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 110;
      gain.gain.value = 0.08 * (options.volume ?? 1);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start();
      this.musicOsc = osc;
      this.musicNodeGain = gain;
    } catch {
      this.musicOsc = null;
      this.musicNodeGain = null;
    }
  }

  private stopSynthMusic(): void {
    try {
      this.musicOsc?.stop();
      this.musicOsc?.disconnect();
      this.musicNodeGain?.disconnect();
    } catch {
      // 忽略
    }
    this.musicOsc = null;
    this.musicNodeGain = null;
  }

  stopMusic(): void {
    this.currentMusicId = null;
    this.stopSynthMusic();
  }

  setMusicVolume(volume: number): void {
    this.musicVolume = Math.max(0, Math.min(1, volume));
    this.applyGains();
  }

  setSfxVolume(volume: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, volume));
    this.applyGains();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyGains();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopSynthMusic();
    this.unlockedState = false;
    try {
      void this.ctx?.close();
    } catch {
      // 忽略
    }
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
  }
}