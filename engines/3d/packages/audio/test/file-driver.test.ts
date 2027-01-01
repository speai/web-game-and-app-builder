import { describe, expect, it, vi } from 'vitest';
import { AudioDirector, FileAudioDriver, type FetchResponseLike } from '@games3d/audio';

interface FakeSource {
  buffer: unknown;
  loop: boolean;
  playbackRate: { value: number };
  connected: unknown[];
  started: number;
  stopped: number;
  connect(node: unknown): void;
  start(when?: number): void;
  stop(): void;
  disconnect(): void;
}

function makeFakeCtx() {
  const created = { gains: [] as FakeGain[], oscs: [] as FakeOsc[], sources: [] as FakeSource[] };
  interface FakeGain {
    gain: { value: number; setTargetAtTime: (v: number, t: number, c: number) => void; setValueAtTime: (v: number, t: number) => void; exponentialRampToValueAtTime: (v: number, t: number) => void };
    targets: number[];
    connected: unknown[];
    connect(node: unknown): void;
  }
  interface FakeOsc {
    type: string;
    frequency: { value: number; setValueAtTime: (v: number, t: number) => void };
    started: number;
    stopped: number;
    connect(node: unknown): void;
    start(when?: number): void;
    stop(when?: number): void;
  }
  let resumeCalls = 0;
  let closeCalls = 0;
  const fake: Record<string, unknown> = {
    state: 'suspended',
    currentTime: 1,
    destination: { tag: 'dest' },
    createGain: () => makeGain(),
    createOscillator: () => makeOsc(),
    createBufferSource: () => makeSource(),
    resume: () => {
      resumeCalls += 1;
      fake.state = 'running';
      return Promise.resolve();
    },
    close: () => {
      closeCalls += 1;
      return Promise.resolve();
    },
    decodeAudioData: (data: ArrayBuffer) => {
      const tag = new TextDecoder().decode(data);
      if (tag.includes('bad')) return Promise.reject(new Error('decode failed'));
      return Promise.resolve({ duration: 1, tag } as unknown as AudioBuffer);
    },
  };
  function FakeAudioContext(): AudioContext {
    return fake as unknown as AudioContext;
  }
  const Ctor = FakeAudioContext as unknown as { new (): AudioContext };
  function makeGain(): FakeGain {
    const gain: FakeGain = {
      gain: {
        value: 0,
        setTargetAtTime(v: number) { gain.targets.push(v); gain.gain.value = v; },
        setValueAtTime(v: number) { gain.gain.value = v; },
        exponentialRampToValueAtTime() {},
      },
      targets: [],
      connected: [],
      connect(node: unknown) { gain.connected.push(node); },
    };
    created.gains.push(gain);
    return gain;
  }
  function makeOsc(): FakeOsc {
    const osc: FakeOsc = {
      type: 'sine',
      frequency: { value: 440, setValueAtTime(v: number) { osc.frequency.value = v; } },
      started: 0,
      stopped: 0,
      connect() {},
      start() { osc.started += 1; },
      stop() { osc.stopped += 1; },
    };
    created.oscs.push(osc);
    return osc;
  }
  function makeSource(): FakeSource {
    const src: FakeSource = {
      buffer: null,
      loop: false,
      playbackRate: { value: 1 },
      connected: [],
      started: 0,
      stopped: 0,
      connect(node: unknown) { src.connected.push(node); },
      start() { src.started += 1; },
      stop() { src.stopped += 1; },
      disconnect() {},
    };
    created.sources.push(src);
    return src;
  }
  return {
    Ctor,
    created,
    get resumeCalls() { return resumeCalls; },
    get closeCalls() { return closeCalls; },
  };
}

function makeFetch(files: Record<string, string>) {
  const calls: string[] = [];
  const impl = async (url: string): Promise<FetchResponseLike> => {
    calls.push(url);
    const text = files[url];
    if (text === undefined) return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) };
    return { ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode(text).buffer };
  };
  return { impl, calls };
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('FileAudioDriver', () => {
  it('没有 AudioContext 工厂时 unlock 返回 false 且不抛错', async () => {
    const driver = new FileAudioDriver({ factory: null, fetchImpl: null });
    expect(await driver.unlock()).toBe(false);
    expect(driver.unlocked).toBe(false);
    expect(() => driver.playCue('ui.tap')).not.toThrow();
    expect(() => driver.playMusic('bgm', { url: '/a.mp3' })).not.toThrow();
    driver.dispose();
    expect(await driver.unlock()).toBe(false);
  });

  it('unlock 创建增益链并恢复 AudioContext；cueUrls 预解码后按文件播放（含音高）', async () => {
    const f = makeFakeCtx();
    const fetchMock = makeFetch({ '/sfx/coin.mp3': 'coin', '/sfx/tap.mp3': 'tap' });
    const driver = new FileAudioDriver({
      factory: f.Ctor,
      fetchImpl: fetchMock.impl,
      cueUrls: { 'game.coin': '/sfx/coin.mp3', 'ui.tap': '/sfx/tap.mp3' },
    });
    expect(await driver.unlock()).toBe(true);
    expect(driver.unlocked).toBe(true);
    expect(f.resumeCalls).toBe(1);
    // master/music/sfx 三个 GainNode
    expect(f.created.gains.length).toBe(3);
    const decoded = await driver.preload();
    expect(decoded).toBe(2);
    expect(driver.hasBuffer('/sfx/coin.mp3')).toBe(true);
    expect(fetchMock.calls).toEqual(['/sfx/coin.mp3', '/sfx/tap.mp3']);
    // 再次 preload 不会重复 fetch
    await driver.preload();
    expect(fetchMock.calls.length).toBe(2);

    driver.playCue('game.coin', { pitch: 1.5, volume: 0.8 });
    expect(driver.stats.cuesPlayed).toBe(1);
    expect(driver.stats.cuesSynth).toBe(0);
    const src = f.created.sources[0];
    expect(src?.started).toBe(1);
    expect(src?.playbackRate.value).toBe(1.5);
    expect((src?.buffer as { tag?: string } | null)?.tag).toBe('coin');
    driver.dispose();
    expect(f.closeCalls).toBe(1);
  });

  it('未映射的 cue 走合成音兜底；加载失败时也回退合成音', async () => {
    const f = makeFakeCtx();
    const fetchMock = makeFetch({ '/sfx/bad.mp3': 'bad' });
    const driver = new FileAudioDriver({ factory: f.Ctor, fetchImpl: fetchMock.impl, cueUrls: { 'game.jump': '/sfx/bad.mp3' } });
    await driver.unlock();
    driver.playCue('ui.tap');
    expect(driver.stats.cuesSynth).toBe(1);
    expect(f.created.oscs[0]?.started).toBe(1);
    // 未解码且失败 → 回退合成音
    driver.playCue('game.jump');
    await flush();
    expect(driver.stats.cuesSynth).toBe(2);
    expect(driver.stats.decodeFail).toBe(1);
    driver.dispose();
  });

  it('BGM：加载后循环播放；切歌停旧起新；stopMusic 取消未完成的加载；音量/静音写入增益', async () => {
    const f = makeFakeCtx();
    const fetchMock = makeFetch({ '/bgm/a.mp3': 'A', '/bgm/b.mp3': 'B' });
    const driver = new FileAudioDriver({ factory: f.Ctor, fetchImpl: fetchMock.impl });
    // unlock 前先请求 BGM：只记录，解锁后自动补播
    driver.playMusic('bgm-a', { url: '/bgm/a.mp3', loop: true });
    expect(driver.currentMusic).toBe('bgm-a');
    expect(fetchMock.calls.length).toBe(0);
    await driver.unlock();
    await flush();
    await flush();
    expect(driver.stats.decodeOk).toBe(1);
    expect(driver.stats.musicStarts).toBe(1);
    expect(f.created.sources.length).toBe(1);
    expect(f.created.sources[0]?.loop).toBe(true);

    driver.playMusic('bgm-b', { url: '/bgm/b.mp3', loop: true });
    await flush();
    await flush();
    expect(f.created.sources[0]?.stopped).toBe(1);
    expect(f.created.sources[1]?.started).toBe(1);
    expect((f.created.sources[1]?.buffer as { tag?: string } | null)?.tag).toBe('B');

    // stopMusic 后即便加载完成也不应起播
    driver.playMusic('bgm-c', { url: '/bgm/c.mp3' });
    driver.stopMusic();
    await flush();
    await flush();
    expect(fetchMock.calls.includes('/bgm/c.mp3')).toBe(true);
    expect(f.created.sources.length).toBe(2);
    expect(driver.currentMusic).toBeNull();

    driver.setMusicVolume(0.25);
    driver.setSfxVolume(0.5);
    driver.setMuted(true);
    const targets = f.created.gains.flatMap((g) => g.targets);
    expect(targets).toContain(0.25);
    expect(targets).toContain(0.5);
    expect(targets).toContain(0);
    driver.dispose();
  });

  it('可以与 AudioDirector 组合：未解锁不播音，解锁后补播 BGM，切后台停/回前台续', async () => {
    const f = makeFakeCtx();
    const fetchMock = makeFetch({ '/bgm/a.mp3': 'A' });
    const driver = new FileAudioDriver({ factory: f.Ctor, fetchImpl: fetchMock.impl });
    const director = new AudioDirector({ driver, prefix: 'g3d.audio.' });
    expect(director.playCue('ui.tap')).toBe(false);
    director.playMusic('bgm-a', { url: '/bgm/a.mp3', loop: true });
    expect(fetchMock.calls.length).toBe(0);
    expect(await director.unlock()).toBe(true);
    await flush();
    await flush();
    expect(f.created.sources.length).toBe(1);
    director.handleVisibility(true);
    expect(f.created.sources[0]?.stopped).toBe(1);
    director.handleVisibility(false);
    await flush();
    await flush();
    expect(f.created.sources.length).toBe(2);
    director.dispose();
  });
});

describe('FileAudioDriver · preload 失败容忍', () => {
  it('fetch 抛异常 / 404 时返回 0 且不抛错', async () => {
    const f = makeFakeCtx();
    const driver = new FileAudioDriver({
      factory: f.Ctor,
      fetchImpl: async (url: string) => {
        if (url === '/boom.mp3') throw new Error('network down');
        return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) };
      },
    });
    await driver.unlock();
    expect(await driver.preload(['/boom.mp3', '/missing.mp3'])).toBe(0);
    expect(driver.stats.decodeFail).toBe(2);
    driver.dispose();
  });

  it('playMusic 无 url 时保持静默（不创建 source）', async () => {
    const f = makeFakeCtx();
    const spy = vi.fn();
    const driver = new FileAudioDriver({ factory: f.Ctor, fetchImpl: spy as unknown as (url: string) => Promise<FetchResponseLike> });
    await driver.unlock();
    driver.playMusic('synth-only');
    await flush();
    expect(spy).not.toHaveBeenCalled();
    expect(f.created.sources.length).toBe(0);
    driver.dispose();
  });
});