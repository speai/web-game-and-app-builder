// kart-lap 音频：3 首主题 BGM + 16 个 SFX（全部程序化合成 CC0，同源本地 mp3）+ 引擎连续循环。
// 只使用 HTMLAudioElement，不依赖 AudioContext 用户手势解锁链；所有 play() 都吞掉 Promise 拒绝。

import type { KartTrackId } from '@games3d/kernel-kart-lap';
import { assetUrl, bgmUrl, CUE_FILES } from './options.js';

export interface CueOptions {
  volume?: number;
  rate?: number;
  /** 同一音效在 80ms 内的重复触发会被合并（撞墙 / 车车碰撞抖动）。 */
  throttleMs?: number;
}

const POOL_SIZE = 3;

export class KartAudio {
  /** 调试 / 验收用：已播放的音效序列（最多保留 64 条）。 */
  readonly cueLog: string[] = [];
  readonly bgmLog: KartTrackId[] = [];
  /** 1.2.0-β/rc 素材库自选配乐（Studio 导出打包为 ./assets/audio/bgm/studio-selected.mp3）；null=用模板原配。 */
  selectedBgmUrl: string | null = null;
  enabled = true;
  volume = 0.8;

  private unlocked = false;
  private disposed = false;
  private pools = new Map<string, HTMLAudioElement[]>();
  private cursors = new Map<string, number>();
  private lastPlayed = new Map<string, number>();
  private bgm: HTMLAudioElement | null = null;
  private bgmTrack: KartTrackId | null = null;
  private engine: HTMLAudioElement | null = null;
  private engineRunning = false;
  private engineRatio = 0;
  private bgmWanted = false;
  private suspended = false;

  /** 首次用户手势后调用：预热并允许播放。 */
  unlock(): void {
    if (this.disposed) return;
    this.unlocked = true;
    if (this.bgmWanted && this.enabled && !this.suspended && this.bgm && this.bgm.paused) {
      void this.bgm.play().catch(() => {});
    }
  }

  playCue(cue: string, opts: CueOptions = {}): void {
    if (this.disposed || !this.enabled || !this.unlocked) return;
    const file = CUE_FILES[cue];
    if (!file) return;
    const now = performance.now();
    const throttle = opts.throttleMs ?? 0;
    const last = this.lastPlayed.get(cue) ?? -1e9;
    if (throttle > 0 && now - last < throttle) return;
    this.lastPlayed.set(cue, now);
    const pool = this.poolFor(cue, file);
    const idx = (this.cursors.get(cue) ?? 0) % pool.length;
    this.cursors.set(cue, idx + 1);
    const el = pool[idx]!;
    try {
      el.pause();
      el.currentTime = 0;
      el.volume = Math.max(0, Math.min(1, (opts.volume ?? 0.85) * this.volume));
      el.playbackRate = Math.max(0.5, Math.min(2, opts.rate ?? 1));
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      /* ignore */
    }
    this.cueLog.push(cue);
    if (this.cueLog.length > 64) this.cueLog.shift();
  }

  startBgm(track: KartTrackId): void {
    if (this.disposed) return;
    this.bgmWanted = true;
    if (this.bgmTrack === track && this.bgm) {
      if (this.enabled && !this.suspended && this.bgm.paused && this.unlocked) void this.bgm.play().catch(() => {});
      return;
    }
    this.stopBgm();
    this.bgmWanted = true;
    this.bgmTrack = track;
    const el = new Audio(assetUrl(this.selectedBgmUrl ?? bgmUrl(track)));
    el.loop = true;
    el.preload = 'auto';
    el.volume = 0.36 * this.volume;
    this.bgm = el;
    this.bgmLog.push(track);
    if (this.bgmLog.length > 16) this.bgmLog.shift();
    if (this.enabled && !this.suspended && this.unlocked) void el.play().catch(() => {});
  }

  stopBgm(): void {
    this.bgmWanted = false;
    if (this.bgm) {
      try {
        this.bgm.pause();
        this.bgm.currentTime = 0;
      } catch {
        /* ignore */
      }
      this.bgm = null;
    }
    if (this.bgmTrack !== null) this.bgmTrack = null;
  }

  /** 开局静音等待发车灯：暂停当前 BGM（保留曲目），发车后 resumeBgm()。 */
  holdBgm(): void {
    if (this.bgm) {
      try {
        this.bgm.pause();
      } catch {
        /* ignore */
      }
    }
  }

  resumeBgm(): void {
    if (this.bgm && this.bgmWanted && this.enabled && !this.suspended && this.unlocked && this.bgm.paused) {
      void this.bgm.play().catch(() => {});
    }
  }

  startEngine(): void {
    if (this.disposed) return;
    this.engineRunning = true;
    if (!this.engine) {
      const el = new Audio(assetUrl(CUE_FILES.engine!));
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      this.engine = el;
    }
    if (this.enabled && !this.suspended && this.unlocked) {
      try {
        const p = this.engine.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch {
        /* ignore */
      }
    }
  }

  /** ratio: 0..1.4 速度比例（1≈极速）；boost: 是否正在加速。 */
  setEngine(ratio: number, boost: boolean): void {
    this.engineRatio = ratio;
    if (!this.engine || !this.engineRunning) return;
    const r = Math.max(0, Math.min(1.5, ratio));
    try {
      this.engine.playbackRate = 0.72 + r * 1.05 + (boost ? 0.12 : 0);
      this.engine.volume = (0.07 + r * 0.12 + (boost ? 0.04 : 0)) * this.volume;
    } catch {
      /* ignore */
    }
  }

  stopEngine(): void {
    this.engineRunning = false;
    if (this.engine) {
      try {
        this.engine.pause();
        this.engine.currentTime = 0;
      } catch {
        /* ignore */
      }
    }
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) {
      if (this.bgm) {
        try {
          this.bgm.pause();
        } catch {
          /* ignore */
        }
      }
      this.stopEngine();
    } else if (this.unlocked && !this.suspended) {
      if (this.bgm && this.bgmWanted && this.bgm.paused) void this.bgm.play().catch(() => {});
      if (this.engineRunning && this.engine && this.engine.paused) void this.engine.play().catch(() => {});
    }
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.bgm) this.bgm.volume = 0.36 * this.volume;
    if (this.engine && this.engineRunning) this.setEngine(this.engineRatio, false);
  }

  /** 切后台 / 锁屏：暂停所有声音，不丢曲目。 */
  suspend(): void {
    this.suspended = true;
    if (this.bgm) {
      try {
        this.bgm.pause();
      } catch {
        /* ignore */
      }
    }
    if (this.engine) {
      try {
        this.engine.pause();
      } catch {
        /* ignore */
      }
    }
  }

  resume(): void {
    if (this.disposed) return;
    this.suspended = false;
    if (!this.enabled || !this.unlocked) return;
    if (this.bgm && this.bgmWanted && this.bgm.paused) void this.bgm.play().catch(() => {});
    if (this.engineRunning && this.engine && this.engine.paused) {
      try {
        const p = this.engine.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch {
        /* ignore */
      }
    }
  }

  dispose(): void {
    this.disposed = true;
    this.stopBgm();
    this.stopEngine();
    for (const pool of this.pools.values()) {
      for (const el of pool) {
        try {
          el.pause();
          el.src = '';
        } catch {
          /* ignore */
        }
      }
    }
    this.pools.clear();
    if (this.engine) {
      try {
        this.engine.src = '';
      } catch {
        /* ignore */
      }
      this.engine = null;
    }
  }

  private poolFor(cue: string, file: string): HTMLAudioElement[] {
    let pool = this.pools.get(cue);
    if (!pool) {
      pool = [];
      for (let i = 0; i < POOL_SIZE; i++) {
        const el = new Audio(assetUrl(file));
        el.preload = 'auto';
        pool.push(el);
      }
      this.pools.set(cue, pool);
    }
    return pool;
  }
}