// rhythm3d 音频引擎：WebAudio 解码 16 个 SFX + 3 首原创曲目；曲目播放由 AudioBufferSourceNode + AudioContext 时钟驱动（音频时钟即主时钟），
// 无 AudioContext / 解码失败 / 自动播放受限时自动回退 performance.now 墙钟，保证任何环境都能玩。菜单循环 BGM 与 SFX 共用同一 AudioContext。

import { SONG_IDS, type SongId } from '@games3d/kernel-rhythm3d';
import { bgmUrl } from './options.js';

const AUDIO = './assets/audio/';

export const CUE_FILES: Record<string, string> = {
  'hit-perfect': `${AUDIO}sfx-hit-perfect.mp3`,
  'hit-great': `${AUDIO}sfx-hit-great.mp3`,
  'hit-good': `${AUDIO}sfx-hit-good.mp3`,
  miss: `${AUDIO}sfx-miss.mp3`,
  empty: `${AUDIO}sfx-empty.mp3`,
  gold: `${AUDIO}sfx-gold.mp3`,
  combo: `${AUDIO}sfx-combo.mp3`,
  count: `${AUDIO}sfx-count.mp3`,
  go: `${AUDIO}sfx-go.mp3`,
  'life-lost': `${AUDIO}sfx-life-lost.mp3`,
  win: `${AUDIO}sfx-win.mp3`,
  fail: `${AUDIO}sfx-fail.mp3`,
  'ui-tap': `${AUDIO}sfx-ui-tap.mp3`,
  'ui-confirm': `${AUDIO}sfx-ui-confirm.mp3`,
  'ui-cancel': `${AUDIO}sfx-ui-cancel.mp3`,
  'ui-toggle': `${AUDIO}sfx-ui-toggle.mp3`,
};

export type CueName = keyof typeof CUE_FILES;

interface SongClock {
  id: SongId;
  node: AudioBufferSourceNode | null;
  startCtx: number;
  wallStart: number;
  fromMs: number;
  usingCtx: boolean;
  paused: boolean;
  pausedAtMs: number;
  /** 开始时 AudioContext 尚未 running：先用墙钟，一旦 ctx 进入 running 由 syncClock() 无感切回音频时钟并从当前位置续播。 */
  pendingSync: boolean;
}

export class RhythmAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private loopNode: AudioBufferSourceNode | null = null;
  private loopId: SongId | null = null;
  private readonly sfxBuffers = new Map<string, AudioBuffer>();
  private readonly songBuffers = new Map<SongId, AudioBuffer>();
  private readonly rawSfx = new Map<string, ArrayBuffer>();
  private readonly rawSongs = new Map<SongId, ArrayBuffer>();
  /** 1.2.0-β/rc 素材库自选配乐：只替换菜单循环 BGM，谱面关卡曲目保持原配以对齐节奏谱面。 */
  selectedBgmUrl: string | null = null;
  private selectedMenuBuffer: AudioBuffer | null = null;
  private song: SongClock | null = null;
  private lastCueAt = new Map<string, number>();

  unlocked = false;
  decodeAvailable = false;
  clockUsingCtx = false;
  muted = false;
  lastError = '';

  private ensureCtx(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      const ctx = new Ctor({ latencyHint: 'interactive' });
      const master = ctx.createGain();
      master.gain.value = 1;
      master.connect(ctx.destination);
      const music = ctx.createGain();
      music.gain.value = 0.85;
      music.connect(master);
      const sfx = ctx.createGain();
      sfx.gain.value = 0.9;
      sfx.connect(master);
      this.ctx = ctx;
      this.master = master;
      this.musicGain = music;
      this.sfxGain = sfx;
      return ctx;
    } catch (err) {
      this.lastError = String(err);
      return null;
    }
  }

  async unlock(): Promise<boolean> {
    const ctx = this.ensureCtx();
    if (!ctx) return false;
    try {
      if (ctx.state === 'suspended') await ctx.resume();
    } catch {
      /* ignore */
    }
    this.unlocked = ctx.state === 'running';
    return this.unlocked;
  }

  private async decode(url: string): Promise<AudioBuffer | null> {
    const ctx = this.ensureCtx();
    if (!ctx) return null;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const ab = await res.arrayBuffer();
      const buf = await new Promise<AudioBuffer>((resolve, reject) => {
        try {
          const p = ctx.decodeAudioData(ab, resolve, reject);
          if (p && typeof (p as Promise<AudioBuffer>).then === 'function') (p as Promise<AudioBuffer>).then(resolve, reject);
        } catch (err) {
          reject(err);
        }
      });
      this.decodeAvailable = true;
      return buf;
    } catch (err) {
      this.lastError = String(err);
      return null;
    }
  }

  /** 预取全部音频（SFX 优先，其次曲目）；任何单条失败都不抛出。 */
  async preloadAll(onProgress?: (done: number, total: number) => void): Promise<void> {
    const cues = Object.keys(CUE_FILES);
    const total = cues.length + SONG_IDS.length;
    let done = 0;
    for (const cue of cues) {
      const buf = await this.decode(CUE_FILES[cue]!);
      if (buf) this.sfxBuffers.set(cue, buf);
      done += 1;
      onProgress?.(done, total);
    }
    for (const id of SONG_IDS) {
      const buf = await this.decode(bgmUrl(id));
      if (buf) this.songBuffers.set(id, buf);
      done += 1;
      onProgress?.(done, total);
    }
    if (this.selectedBgmUrl) {
      this.selectedMenuBuffer = await this.decode(this.selectedBgmUrl);
    }
  }

  hasSong(id: SongId): boolean {
    return this.songBuffers.has(id);
  }

  playCue(cue: CueName, opts: { vol?: number; rate?: number; throttleMs?: number } = {}): void {
    const ctx = this.ctx;
    if (!ctx || this.muted) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
      const now = performance.now();
      const throttle = opts.throttleMs ?? 0;
      if (throttle > 0 && now - (this.lastCueAt.get(cue) ?? -1e9) < throttle) return;
      this.lastCueAt.set(cue, now);
      const buf = this.sfxBuffers.get(cue);
      if (!buf || !this.sfxGain) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      if (opts.rate) src.playbackRate.value = opts.rate;
      const g = ctx.createGain();
      g.gain.value = opts.vol ?? 0.85;
      src.connect(g);
      g.connect(this.sfxGain);
      src.start();
    } catch {
      /* 音频失败不影响游戏 */
    }
  }

  playMenuLoop(id: SongId, vol = 0.5): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain || this.muted) return;
    if (this.loopId === id && this.loopNode) return;
    this.stopMenuLoop();
    const buf = (this.selectedBgmUrl && this.selectedMenuBuffer) || this.songBuffers.get(id);
    if (!buf) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const g = ctx.createGain();
      g.gain.value = vol;
      src.connect(g);
      g.connect(this.musicGain);
      src.start(0, 0.0);
      this.loopNode = src;
      this.loopId = id;
    } catch {
      this.loopNode = null;
      this.loopId = null;
    }
  }

  stopMenuLoop(): void {
    if (this.loopNode) {
      try {
        this.loopNode.stop();
      } catch {
        /* already stopped */
      }
      try {
        this.loopNode.disconnect();
      } catch {
        /* ignore */
      }
    }
    this.loopNode = null;
    this.loopId = null;
  }

  /** 开始播放曲目并作为主时钟。fromMs 用于暂停后恢复。 */
  startSong(id: SongId, opts: { fromMs?: number; leadInMs?: number } = {}): void {
    this.stopSong();
    const fromMs = Math.max(0, opts.fromMs ?? 0);
    const leadInMs = Math.max(0, opts.leadInMs ?? 0);
    const now = performance.now();
    const ctx = this.ctx;
    const buf = this.songBuffers.get(id);
    let node: AudioBufferSourceNode | null = null;
    let usingCtx = false;
    let startCtx = 0;
    if (ctx && buf && this.musicGain) {
      try {
        if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
        if (ctx.state === 'running') {
          node = ctx.createBufferSource();
          node.buffer = buf;
          node.connect(this.musicGain);
          startCtx = ctx.currentTime + leadInMs / 1000;
          node.start(startCtx, fromMs / 1000);
          usingCtx = true;
        }
      } catch (err) {
        this.lastError = String(err);
        node = null;
        usingCtx = false;
      }
    }
    this.clockUsingCtx = usingCtx;
    this.song = { id, node, startCtx, wallStart: now + leadInMs, fromMs, usingCtx, paused: false, pausedAtMs: fromMs, pendingSync: !usingCtx && !!ctx && !!buf };
  }

  /** 无感时钟接管：开局时若 AudioContext 还处于 suspended（自动播放策略），等它 running 后按当前进度切入音频时钟并同步出声。 */
  syncClock(): void {
    const s = this.song;
    if (!s || s.paused || s.usingCtx || !s.pendingSync) return;
    const ctx = this.ctx;
    const buf = this.songBuffers.get(s.id);
    if (!ctx || !buf || !this.musicGain) return;
    if (ctx.state !== 'running') return;
    const elapsedMs = s.fromMs + (performance.now() - s.wallStart);
    if (elapsedMs < 0) return;
    if (elapsedMs >= buf.duration * 1000 - 80) {
      s.pendingSync = false;
      return;
    }
    try {
      const node = ctx.createBufferSource();
      node.buffer = buf;
      node.connect(this.musicGain);
      const startCtx = ctx.currentTime + 0.02;
      const offsetMs = elapsedMs + 20;
      node.start(startCtx, offsetMs / 1000);
      s.node = node;
      s.usingCtx = true;
      s.pendingSync = false;
      s.startCtx = startCtx;
      s.fromMs = offsetMs;
      this.clockUsingCtx = true;
    } catch (err) {
      this.lastError = String(err);
      s.pendingSync = false;
    }
  }

  /** 主时钟：曲目播放位置（毫秒）。音频时钟优先，否则墙钟。 */
  getTimeMs(): number {
    const s = this.song;
    if (!s) return 0;
    if (s.paused) return s.pausedAtMs;
    if (s.usingCtx && this.ctx) return s.fromMs + (this.ctx.currentTime - s.startCtx) * 1000;
    return s.fromMs + (performance.now() - s.wallStart);
  }

  pauseSong(): void {
    const s = this.song;
    if (!s || s.paused) return;
    s.pausedAtMs = Math.max(0, this.getTimeMs());
    s.paused = true;
    if (s.node) {
      try {
        s.node.stop();
      } catch {
        /* ignore */
      }
      try {
        s.node.disconnect();
      } catch {
        /* ignore */
      }
      s.node = null;
    }
  }

  resumeSong(): void {
    const s = this.song;
    if (!s || !s.paused) return;
    const fromMs = s.pausedAtMs;
    const id = s.id;
    this.startSong(id, { fromMs });
  }

  stopSong(): void {
    const s = this.song;
    if (s?.node) {
      try {
        s.node.stop();
      } catch {
        /* ignore */
      }
      try {
        s.node.disconnect();
      } catch {
        /* ignore */
      }
    }
    this.song = null;
    this.clockUsingCtx = false;
  }

  currentSongId(): SongId | null {
    return this.song?.id ?? null;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 1;
  }

  /** 应用切后台：挂起 AudioContext（同时冻结音频时钟）。 */
  suspend(): void {
    try {
      if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend().catch(() => undefined);
    } catch {
      /* ignore */
    }
  }

  resume(): void {
    try {
      if (this.ctx && this.ctx.state === 'suspended' && this.unlocked) void this.ctx.resume().catch(() => undefined);
    } catch {
      /* ignore */
    }
  }

  dispose(): void {
    this.stopSong();
    this.stopMenuLoop();
    try {
      if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close().catch(() => undefined);
    } catch {
      /* ignore */
    }
    this.ctx = null;
  }
}
