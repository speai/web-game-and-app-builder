// room-decor 音频引擎：WebAudio 解码 16 个原创 SFX + 3 首原创循环 BGM；BGM 按壁纸切换（奶油晨光 / 鼠尾草花园 / 暮色小馆），
// 带 0.7s 交叉淡入淡出；无 AudioContext / 解码失败 / 自动播放受限时静默降级，任何音频失败都不影响装修。

import { BGM_IDS, CUE_FILES, bgmUrl, type BgmId, type CueName } from './options.js';

export class RoomAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private loopNode: AudioBufferSourceNode | null = null;
  private loopGain: GainNode | null = null;
  private loopId: BgmId | null = null;
  private readonly sfxBuffers = new Map<string, AudioBuffer>();
  private readonly bgmBuffers = new Map<BgmId, AudioBuffer>();
  /** 1.2.0-β/rc 素材库自选配乐：非空时 3 个 wallpaper BGM 槽位统一使用该曲目（只解码一次）。 */
  selectedBgmUrl: string | null = null;
  private lastCueAt = new Map<string, number>();

  unlocked = false;
  decodeAvailable = false;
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
      music.gain.value = 0.8;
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

  /** 预取全部音频（SFX 优先，其次 BGM）；任何单条失败都不抛出。 */
  async preloadAll(onProgress?: (done: number, total: number) => void): Promise<void> {
    const cues = Object.keys(CUE_FILES);
    const total = cues.length + BGM_IDS.length;
    let done = 0;
    for (const cue of cues) {
      const url = CUE_FILES[cue]!;
      const buf = await this.decode(url);
      if (buf) this.sfxBuffers.set(cue, buf);
      done += 1;
      onProgress?.(done, total);
    }
    let selectedBuf: AudioBuffer | null | undefined;
    for (const id of BGM_IDS) {
      let buf: AudioBuffer | null;
      if (this.selectedBgmUrl) {
        if (selectedBuf === undefined) selectedBuf = await this.decode(this.selectedBgmUrl);
        // 自选曲目解码失败时回退到模板原配，避免静音
        buf = selectedBuf ?? (await this.decode(bgmUrl(id)));
      } else {
        buf = await this.decode(bgmUrl(id));
      }
      if (buf) this.bgmBuffers.set(id, buf);
      done += 1;
      onProgress?.(done, total);
    }
  }

  hasBgm(id: BgmId): boolean {
    return this.bgmBuffers.has(id);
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
      /* 音频失败不影响装修 */
    }
  }

  /** 切换循环 BGM（同一首则不重启）；0.7s 淡出旧曲 / 淡入新曲。 */
  playBgm(id: BgmId, vol = 0.5): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain || this.muted) return;
    if (this.loopId === id && this.loopNode) return;
    this.stopBgm(0.5);
    const buf = this.bgmBuffers.get(id);
    if (!buf) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const g = ctx.createGain();
      const t = ctx.currentTime;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.7);
      src.connect(g);
      g.connect(this.musicGain);
      src.start(t);
      this.loopNode = src;
      this.loopGain = g;
      this.loopId = id;
    } catch {
      this.loopNode = null;
      this.loopGain = null;
      this.loopId = null;
    }
  }

  stopBgm(fadeSec = 0.4): void {
    const node = this.loopNode;
    const gain = this.loopGain;
    const ctx = this.ctx;
    this.loopNode = null;
    this.loopGain = null;
    this.loopId = null;
    if (!node) return;
    try {
      if (ctx && gain) {
        const t = ctx.currentTime;
        gain.gain.cancelScheduledValues(t);
        gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t);
        gain.gain.linearRampToValueAtTime(0.0001, t + Math.max(0.05, fadeSec));
        node.stop(t + Math.max(0.05, fadeSec) + 0.03);
      } else {
        node.stop();
      }
    } catch {
      /* already stopped */
    }
  }

  currentBgm(): BgmId | null {
    return this.loopId;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 1;
  }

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
    this.stopBgm(0.05);
    try {
      if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close().catch(() => undefined);
    } catch {
      /* ignore */
    }
    this.ctx = null;
  }
}