// AudioDirector：统一的音频门面（静音持久化 / BGM / 语义 cue / 压低 duck / 切后台暂停）。
// 规则：首次用户手势前不播音（unlock 之前 playCue / playMusic 不触发驱动）；切后台自动暂停 BGM，回前台恢复。

import type { AudioCue } from './cues.js';
import { NoopAudioDriver, type AudioDriver, type MusicPlayOptions } from './driver.js';

export interface KeyValueStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface AudioDirectorOptions {
  driver?: AudioDriver;
  storage?: KeyValueStorageLike | null;
  prefix?: string;
  muted?: boolean;
  musicVolume?: number;
  sfxVolume?: number;
}

export const AUDIO_STORAGE_KEYS = {
  muted: 'muted',
  musicVolume: 'musicVolume',
  sfxVolume: 'sfxVolume',
} as const;

export function clampVolume(value: number, fallback = 0.8): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

/** 有效音乐音量 = 静音 ? 0 : 基础音量 × (1 - duck)；纯函数方便断言 */
export function computeEffectiveMusicVolume(baseVolume: number, duckLevel: number, muted: boolean): number {
  if (muted) return 0;
  return clampVolume(baseVolume) * (1 - clampVolume(duckLevel, 0));
}

export class AudioDirector {
  readonly driver: AudioDriver;
  private readonly storage: KeyValueStorageLike | null;
  private readonly prefix: string;
  private mutedState: boolean;
  private musicVol: number;
  private sfxVol: number;
  private duckLevel = 0;
  private unlockedState = false;
  private currentMusicId: string | null = null;
  private currentMusicOptions: MusicPlayOptions | null = null;
  private backgroundPaused = false;
  private disposed = false;

  constructor(options: AudioDirectorOptions = {}) {
    this.driver = options.driver ?? new NoopAudioDriver();
    this.storage = options.storage ?? null;
    this.prefix = options.prefix ?? 'g3d.audio.';
    this.mutedState = options.muted ?? this.readBoolean(AUDIO_STORAGE_KEYS.muted, false);
    this.musicVol = clampVolume(options.musicVolume ?? this.readNumber(AUDIO_STORAGE_KEYS.musicVolume, 0.7), 0.7);
    this.sfxVol = clampVolume(options.sfxVolume ?? this.readNumber(AUDIO_STORAGE_KEYS.sfxVolume, 0.8), 0.8);
    this.driver.setMuted(this.mutedState);
    this.driver.setMusicVolume(this.effectiveMusicVolume());
    this.driver.setSfxVolume(this.effectiveSfxVolume());
  }

  private readBoolean(key: string, fallback: boolean): boolean {
    const raw = this.storage?.getItem(this.prefix + key);
    if (raw === '1') return true;
    if (raw === '0') return false;
    return fallback;
  }

  private readNumber(key: string, fallback: number): number {
    const raw = this.storage?.getItem(this.prefix + key);
    if (raw === null || raw === undefined) return fallback;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  private persist(key: string, value: string): void {
    try {
      this.storage?.setItem(this.prefix + key, value);
    } catch {
      // 存储不可用时忽略
    }
  }

  get unlocked(): boolean {
    return this.unlockedState;
  }

  get muted(): boolean {
    return this.mutedState;
  }

  get musicVolume(): number {
    return this.musicVol;
  }

  get sfxVolume(): number {
    return this.sfxVol;
  }

  get duckLevelValue(): number {
    return this.duckLevel;
  }

  get currentMusic(): string | null {
    return this.currentMusicId;
  }

  get isBackgroundPaused(): boolean {
    return this.backgroundPaused;
  }

  effectiveMusicVolume(): number {
    return computeEffectiveMusicVolume(this.musicVol, this.duckLevel, this.mutedState);
  }

  effectiveSfxVolume(): number {
    return this.mutedState ? 0 : this.sfxVol;
  }

  /** 首次用户手势里调用：解锁音频上下文；成功后若之前请求过 BGM 会补播 */
  async unlock(): Promise<boolean> {
    if (this.disposed) return false;
    if (this.unlockedState) return true;
    const ok = await this.driver.unlock();
    if (!ok) return false;
    this.unlockedState = true;
    if (this.currentMusicId && !this.backgroundPaused) {
      this.driver.playMusic(this.currentMusicId, this.currentMusicOptions ?? undefined);
    }
    return true;
  }

  setMuted(muted: boolean): void {
    this.mutedState = muted;
    this.driver.setMuted(muted);
    this.driver.setMusicVolume(this.effectiveMusicVolume());
    this.driver.setSfxVolume(this.effectiveSfxVolume());
    this.persist(AUDIO_STORAGE_KEYS.muted, muted ? '1' : '0');
  }

  toggleMuted(): boolean {
    this.setMuted(!this.mutedState);
    return this.mutedState;
  }

  setMusicVolume(volume: number): void {
    this.musicVol = clampVolume(volume, this.musicVol);
    this.driver.setMusicVolume(this.effectiveMusicVolume());
    this.persist(AUDIO_STORAGE_KEYS.musicVolume, String(this.musicVol));
  }

  setSfxVolume(volume: number): void {
    this.sfxVol = clampVolume(volume, this.sfxVol);
    this.driver.setSfxVolume(this.effectiveSfxVolume());
    this.persist(AUDIO_STORAGE_KEYS.sfxVolume, String(this.sfxVol));
  }

  /** 播放语义 cue：未解锁 / 静音 / 已释放时返回 false 且不打扰驱动 */
  playCue(cue: AudioCue): boolean {
    if (this.disposed || !this.unlockedState || this.mutedState) return false;
    this.driver.playCue(cue, { volume: this.effectiveSfxVolume() });
    return true;
  }

  /** 播放 BGM：未解锁时只记下请求，unlock 后自动补播 */
  playMusic(id: string, options: MusicPlayOptions = {}): boolean {
    if (this.disposed) return false;
    this.currentMusicId = id;
    this.currentMusicOptions = { ...options };
    this.backgroundPaused = false;
    if (!this.unlockedState) return false;
    this.driver.playMusic(id, { ...options, volume: (options.volume ?? 1) });
    return true;
  }

  stopMusic(): void {
    this.currentMusicId = null;
    this.currentMusicOptions = null;
    this.backgroundPaused = false;
    this.driver.stopMusic();
  }

  /** 压低 BGM（弹窗 / 暂停 / 结算时）；amount 0..1 */
  duck(amount: number): void {
    this.duckLevel = clampVolume(amount, 0);
    this.driver.setMusicVolume(this.effectiveMusicVolume());
  }

  unduck(): void {
    this.duck(0);
  }

  /** 切后台：暂停 BGM；回前台：若仍有 BGM 请求则恢复 */
  handleVisibility(hidden: boolean): void {
    if (this.disposed) return;
    if (hidden) {
      if (this.backgroundPaused) return;
      this.backgroundPaused = true;
      this.driver.stopMusic();
    } else {
      if (!this.backgroundPaused) return;
      this.backgroundPaused = false;
      if (this.currentMusicId && this.unlockedState) {
        this.driver.playMusic(this.currentMusicId, this.currentMusicOptions ?? undefined);
      }
    }
  }

  describe(): {
    unlocked: boolean;
    muted: boolean;
    musicVolume: number;
    sfxVolume: number;
    effectiveMusicVolume: number;
    effectiveSfxVolume: number;
    duck: number;
    currentMusic: string | null;
    backgroundPaused: boolean;
  } {
    return {
      unlocked: this.unlockedState,
      muted: this.mutedState,
      musicVolume: this.musicVol,
      sfxVolume: this.sfxVol,
      effectiveMusicVolume: this.effectiveMusicVolume(),
      effectiveSfxVolume: this.effectiveSfxVolume(),
      duck: this.duckLevel,
      currentMusic: this.currentMusicId,
      backgroundPaused: this.backgroundPaused,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.driver.dispose();
  }
}