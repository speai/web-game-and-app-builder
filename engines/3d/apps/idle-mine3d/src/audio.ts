// idle-mine3d 音频：3 首主题 BGM + 16 个 SFX（全部程序化合成 CC0，同源本地 mp3）。
// 只使用 HTMLAudioElement，不依赖 AudioContext 用户手势解锁链；所有 play() 都吞掉 Promise 拒绝。

import type { MineTheme } from '@games3d/kernel-idle-mine3d';
import { assetUrl, bgmUrl, CUE_FILES } from './options.js';

export interface CueOptions {
  volume?: number;
  rate?: number;
  /** 同一音效在 throttleMs 内的重复触发会被合并（连点敲击 / 暴击）。 */
  throttleMs?: number;
}

const POOL_SIZE = 3;

export class MineAudio {
  /** 调试 / 验收用：已播放的音效序列（最多保留 64 条）。 */
  readonly cueLog: string[] = [];
  readonly bgmLog: MineTheme[] = [];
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
  private bgmTheme: MineTheme | null = null;
  private bgmWanted = false;
  private suspended = false;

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

  startBgm(theme: MineTheme): void {
    if (this.disposed) return;
    this.bgmWanted = true;
    if (this.bgmTheme === theme && this.bgm) {
      if (this.enabled && !this.suspended && this.bgm.paused && this.unlocked) void this.bgm.play().catch(() => {});
      return;
    }
    this.stopBgm();
    this.bgmWanted = true;
    this.bgmTheme = theme;
    const el = new Audio(assetUrl(this.selectedBgmUrl ?? bgmUrl(theme)));
    el.loop = true;
    el.preload = 'auto';
    el.volume = 0.34 * this.volume;
    this.bgm = el;
    this.bgmLog.push(theme);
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
    if (this.bgmTheme !== null) this.bgmTheme = null;
  }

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
    } else if (this.unlocked && !this.suspended && this.bgm && this.bgmWanted && this.bgm.paused) {
      void this.bgm.play().catch(() => {});
    }
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.bgm) this.bgm.volume = 0.34 * this.volume;
  }

  suspend(): void {
    this.suspended = true;
    if (this.bgm) {
      try {
        this.bgm.pause();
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
  }

  dispose(): void {
    this.disposed = true;
    this.stopBgm();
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
    if (this.bgm) {
      try {
        this.bgm.pause();
        this.bgm.src = '';
      } catch {
        /* ignore */
      }
      this.bgm = null;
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