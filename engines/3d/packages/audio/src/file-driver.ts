// FileAudioDriver：用真实音频文件（MP3）播放 BGM 与音效；语义 cue → 文件 URL 由调用方注入，缺失或加载失败时可回退合成音。
// 浏览器约束：AudioContext 必须在首次用户手势里 unlock；fetch 可以在 unlock 前预取，但 decodeAudioData 需要 AudioContext。

import { synthToneForCue, type CuePlayOptions, type MusicPlayOptions } from './driver.js';
import type { AudioDriver } from './driver.js';
import type { AudioCue } from './cues.js';

type AudioContextCtor = new () => AudioContext;

export interface FetchResponseLike {
  ok: boolean;
  status?: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export type FetchLike = (url: string) => Promise<FetchResponseLike>;

export interface FileAudioDriverOptions {
  /** 可注入工厂（测试 / 非浏览器环境）；缺省从 window 取 AudioContext */
  factory?: AudioContextCtor | null;
  /** 可注入 fetch；缺省使用全局 fetch（若存在） */
  fetchImpl?: FetchLike | null;
  /** 语义 cue → 音频文件 URL */
  cueUrls?: Partial<Record<AudioCue, string>>;
  /** 文件缺失 / 加载失败时是否用合成音兜底，默认 true */
  fallbackSynth?: boolean;
}

interface MusicRequest {
  id: string;
  url?: string;
  loop: boolean;
  volume: number;
}

function findAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function findFetch(): FetchLike | null {
  if (typeof fetch !== 'function') return null;
  return (url: string) => fetch(url);
}

function clamp01(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

export class FileAudioDriver implements AudioDriver {
  readonly name = 'file-audio';
  private readonly factory: AudioContextCtor | null;
  private readonly fetchImpl: FetchLike | null;
  private readonly cueUrls: Partial<Record<AudioCue, string>>;
  private readonly fallbackSynth: boolean;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private muted = false;
  private musicVolume = 0.7;
  private sfxVolume = 0.8;
  private unlockedState = false;
  private disposed = false;
  private musicSource: AudioBufferSourceNode | null = null;
  private musicRequest: MusicRequest | null = null;
  private musicToken = 0;
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly loading = new Map<string, Promise<AudioBuffer | null>>();
  /** 统计（调试 / 单测） */
  readonly stats = { decodeOk: 0, decodeFail: 0, cuesPlayed: 0, cuesSynth: 0, musicStarts: 0 };

  constructor(options: FileAudioDriverOptions = {}) {
    this.factory = options.factory === undefined ? findAudioContextCtor() : options.factory;
    this.fetchImpl = options.fetchImpl === undefined ? findFetch() : options.fetchImpl;
    this.cueUrls = { ...(options.cueUrls ?? {}) };
    this.fallbackSynth = options.fallbackSynth ?? true;
  }

  get unlocked(): boolean {
    return this.unlockedState;
  }

  get currentMusic(): string | null {
    return this.musicRequest?.id ?? null;
  }

  get decodedCount(): number {
    return this.buffers.size;
  }

  hasBuffer(url: string): boolean {
    return this.buffers.has(url);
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
    } catch {
      return false;
    }
    if (this.musicRequest) {
      const req = this.musicRequest;
      this.musicToken += 1;
      void this.startMusic(req, this.musicToken);
    }
    return true;
  }

  private applyGains(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    try {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.02);
      this.musicGain.gain.setTargetAtTime(this.musicVolume, t, 0.04);
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, t, 0.02);
    } catch {
      // 某些简化实现没有 setTargetAtTime：忽略
    }
  }

  /** 预取并解码一组 URL（去重）；返回成功解码数量；任何失败都不抛错 */
  async preload(urls?: readonly string[]): Promise<number> {
    const list = urls ?? [...new Set(Object.values(this.cueUrls).filter((u): u is string => typeof u === 'string' && u.length > 0))];
    let ok = 0;
    for (const url of list) {
      const buf = await this.ensureBuffer(url);
      if (buf) ok += 1;
    }
    return ok;
  }

  private ensureBuffer(url: string): Promise<AudioBuffer | null> {
    const cached = this.buffers.get(url);
    if (cached) return Promise.resolve(cached);
    const pending = this.loading.get(url);
    if (pending) return pending;
    const p = this.loadBuffer(url).finally(() => {
      this.loading.delete(url);
    });
    this.loading.set(url, p);
    return p;
  }

  private async loadBuffer(url: string): Promise<AudioBuffer | null> {
    if (this.disposed || !this.ctx || !this.fetchImpl) return null;
    try {
      const response = await this.fetchImpl(url);
      if (!response.ok) {
        this.stats.decodeFail += 1;
        return null;
      }
      const data = await response.arrayBuffer();
      const buffer = await this.ctx.decodeAudioData(data);
      if (!buffer) {
        this.stats.decodeFail += 1;
        return null;
      }
      this.buffers.set(url, buffer);
      this.stats.decodeOk += 1;
      return buffer;
    } catch {
      this.stats.decodeFail += 1;
      return null;
    }
  }

  playCue(cue: AudioCue, options: CuePlayOptions = {}): void {
    if (this.disposed || !this.unlockedState || !this.ctx || !this.sfxGain) return;
    const url = this.cueUrls[cue];
    if (!url) {
      this.playSynthCue(cue, options);
      return;
    }
    const cached = this.buffers.get(url);
    if (cached) {
      this.playBufferOneShot(cached, options);
      return;
    }
    // 尚未解码：后台加载，完成时若仍可播则补播一次；失败回退合成音
    void this.ensureBuffer(url).then((buffer) => {
      if (this.disposed || !this.unlockedState) return;
      if (buffer) this.playBufferOneShot(buffer, options);
      else if (this.fallbackSynth) this.playSynthCue(cue, options);
    });
  }

  private playBufferOneShot(buffer: AudioBuffer, options: CuePlayOptions): void {
    if (!this.ctx || !this.sfxGain) return;
    try {
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      const rate = Math.max(0.25, Math.min(4, options.pitch ?? 1));
      try {
        source.playbackRate.value = rate;
      } catch {
        // 忽略只读实现
      }
      const gain = this.ctx.createGain();
      gain.gain.value = clamp01(options.volume ?? 1, 1);
      source.connect(gain);
      gain.connect(this.sfxGain);
      source.start(0);
      this.stats.cuesPlayed += 1;
    } catch {
      // 播放失败不影响游戏
    }
  }

  private playSynthCue(cue: AudioCue, options: CuePlayOptions): void {
    if (!this.ctx || !this.sfxGain) return;
    try {
      const tone = synthToneForCue(cue);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime;
      const durationSec = tone.durationMs / 1000;
      const peak = Math.max(0.0001, tone.gain * clamp01(options.volume ?? 1, 1));
      osc.type = tone.type;
      osc.frequency.setValueAtTime(tone.frequency * (options.pitch ?? 1), now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + durationSec + 0.02);
      this.stats.cuesSynth += 1;
    } catch {
      // 忽略
    }
  }

  playMusic(id: string, options: MusicPlayOptions = {}): void {
    this.musicToken += 1;
    const token = this.musicToken;
    this.stopMusicSource();
    this.musicRequest = { id, url: options.url, loop: options.loop ?? true, volume: options.volume ?? 1 };
    if (this.disposed || !this.unlockedState || !this.ctx) return;
    if (!options.url) return;
    void this.startMusic(this.musicRequest, token);
  }

  private async startMusic(req: MusicRequest, token: number): Promise<void> {
    if (!req.url) return;
    const buffer = await this.ensureBuffer(req.url);
    if (!buffer || this.disposed || !this.ctx || !this.musicGain) return;
    if (token !== this.musicToken) return;
    try {
      this.stopMusicSource();
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = req.loop;
      source.connect(this.musicGain);
      source.start(0);
      this.musicSource = source;
      this.stats.musicStarts += 1;
    } catch {
      this.musicSource = null;
    }
  }

  private stopMusicSource(): void {
    const source = this.musicSource;
    this.musicSource = null;
    if (!source) return;
    try {
      source.stop();
    } catch {
      // 忽略
    }
    try {
      source.disconnect();
    } catch {
      // 忽略
    }
  }

  stopMusic(): void {
    this.musicToken += 1;
    this.musicRequest = null;
    this.stopMusicSource();
  }

  setMusicVolume(volume: number): void {
    this.musicVolume = clamp01(volume, this.musicVolume);
    this.applyGains();
  }

  setSfxVolume(volume: number): void {
    this.sfxVolume = clamp01(volume, this.sfxVolume);
    this.applyGains();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyGains();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.musicToken += 1;
    this.stopMusicSource();
    this.musicRequest = null;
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
    this.buffers.clear();
  }
}