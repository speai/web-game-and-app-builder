import { describe, expect, it } from 'vitest';
import {
  AUDIO_CUES,
  AudioDirector,
  NoopAudioDriver,
  WebAudioDriver,
  clampVolume,
  computeEffectiveMusicVolume,
  isAudioCue,
  synthToneForCue,
  type AudioCue,
} from '@games3d/audio';

function makeStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); },
    dump: () => Object.fromEntries(map),
  };
}

describe('audio cues', () => {
  it('defines at least 36 unique semantic cues', () => {
    expect(AUDIO_CUES.length).toBeGreaterThanOrEqual(36);
    expect(new Set(AUDIO_CUES).size).toBe(AUDIO_CUES.length);
    expect(isAudioCue('game.jump')).toBe(true);
    expect(isAudioCue('game.nope')).toBe(false);
  });

  it('provides synth fallbacks for every cue', () => {
    for (const cue of AUDIO_CUES) {
      const tone = synthToneForCue(cue as AudioCue);
      expect(tone.frequency).toBeGreaterThan(0);
      expect(tone.durationMs).toBeGreaterThan(0);
      expect(tone.gain).toBeGreaterThan(0);
    }
  });
});

describe('NoopAudioDriver / WebAudioDriver', () => {
  it('records calls in the noop driver', async () => {
    const driver = new NoopAudioDriver();
    expect(driver.unlocked).toBe(false);
    expect(await driver.unlock()).toBe(true);
    expect(driver.unlocked).toBe(true);
    driver.playCue('game.coin');
    driver.playMusic('bgm-main');
    driver.stopMusic();
    driver.setMuted(true);
    expect(driver.calls).toEqual(['unlock', 'cue:game.coin', 'music:bgm-main', 'stopMusic', 'muted:true']);
  });

  it('WebAudioDriver degrades to no-op without an AudioContext', async () => {
    const driver = new WebAudioDriver(null);
    expect(driver.unlocked).toBe(false);
    expect(await driver.unlock()).toBe(false);
    expect(() => driver.playCue('ui.tap')).not.toThrow();
    expect(() => driver.playMusic('x')).not.toThrow();
    expect(driver.currentMusic).toBe('x');
    driver.stopMusic();
    expect(driver.currentMusic).toBeNull();
    driver.dispose();
    expect(await driver.unlock()).toBe(false);
  });
});

describe('AudioDirector', () => {
  it('computes effective music volume with mute and duck', () => {
    expect(computeEffectiveMusicVolume(0.7, 0, false)).toBeCloseTo(0.7, 8);
    expect(computeEffectiveMusicVolume(0.7, 0.5, false)).toBeCloseTo(0.35, 8);
    expect(computeEffectiveMusicVolume(0.7, 0, true)).toBe(0);
    expect(computeEffectiveMusicVolume(2, 0, false)).toBe(1);
    expect(clampVolume(Number.NaN, 0.4)).toBe(0.4);
  });

  it('loads persisted mute / volume settings and clamps volumes', () => {
    const storage = makeStorage({ 'g3d.audio.muted': '1', 'g3d.audio.musicVolume': '0.3', 'g3d.audio.sfxVolume': '9' });
    const driver = new NoopAudioDriver();
    const director = new AudioDirector({ driver, storage });
    expect(director.muted).toBe(true);
    expect(director.musicVolume).toBeCloseTo(0.3, 8);
    expect(director.sfxVolume).toBe(1);
    expect(driver.calls).toContain('muted:true');
    director.setMusicVolume(-5);
    expect(director.musicVolume).toBe(0);
    director.setSfxVolume(0.5);
    expect(storage.dump()['g3d.audio.sfxVolume']).toBe('0.5');
  });

  it('blocks cues before unlock and allows them afterwards', async () => {
    const driver = new NoopAudioDriver();
    const director = new AudioDirector({ driver });
    expect(director.playCue('ui.tap')).toBe(false);
    expect(driver.calls.some((c) => c.startsWith('cue:'))).toBe(false);
    expect(await director.unlock()).toBe(true);
    expect(director.unlocked).toBe(true);
    expect(director.playCue('ui.tap')).toBe(true);
    expect(driver.calls).toContain('cue:ui.tap');
  });

  it('blocks sfx when muted and persists mute toggles', async () => {
    const storage = makeStorage();
    const driver = new NoopAudioDriver();
    const director = new AudioDirector({ driver, storage });
    expect(await director.unlock()).toBe(true);
    director.setMuted(true);
    expect(director.playCue('game.coin')).toBe(false);
    expect(storage.dump()['g3d.audio.muted']).toBe('1');
    expect(director.toggleMuted()).toBe(false);
    expect(storage.dump()['g3d.audio.muted']).toBe('0');
    expect(director.playCue('game.coin')).toBe(true);
  });

  it('remembers a BGM request before unlock and starts it after unlock', async () => {
    const driver = new NoopAudioDriver();
    const director = new AudioDirector({ driver });
    expect(director.playMusic('bgm-main', { loop: true })).toBe(false);
    expect(director.currentMusic).toBe('bgm-main');
    await director.unlock();
    expect(driver.calls).toContain('music:bgm-main');
    director.stopMusic();
    expect(director.currentMusic).toBeNull();
    expect(driver.calls).toContain('stopMusic');
  });

  it('ducks and restores the effective music volume while playing', async () => {
    const driver = new NoopAudioDriver();
    const director = new AudioDirector({ driver, musicVolume: 0.8 });
    await director.unlock();
    director.duck(0.5);
    expect(director.duckLevelValue).toBe(0.5);
    expect(director.effectiveMusicVolume()).toBeCloseTo(0.4, 8);
    director.unduck();
    expect(director.effectiveMusicVolume()).toBeCloseTo(0.8, 8);
    director.setMuted(true);
    expect(director.effectiveMusicVolume()).toBe(0);
    expect(director.effectiveSfxVolume()).toBe(0);
  });

  it('pauses music in background and resumes it when visible again', async () => {
    const driver = new NoopAudioDriver();
    const director = new AudioDirector({ driver });
    await director.unlock();
    director.playMusic('bgm-main');
    driver.calls.length = 0;
    director.handleVisibility(true);
    expect(director.isBackgroundPaused).toBe(true);
    expect(driver.calls).toEqual(['stopMusic']);
    director.handleVisibility(true); // idempotent
    expect(driver.calls).toEqual(['stopMusic']);
    director.handleVisibility(false);
    expect(director.isBackgroundPaused).toBe(false);
    expect(driver.calls).toEqual(['stopMusic', 'music:bgm-main']);
  });

  it('does not resume background music if nothing was playing', async () => {
    const driver = new NoopAudioDriver();
    const director = new AudioDirector({ driver });
    await director.unlock();
    director.handleVisibility(true);
    driver.calls.length = 0;
    director.handleVisibility(false);
    expect(driver.calls).toEqual([]);
  });

  it('disposes the driver and ignores later calls', async () => {
    const driver = new NoopAudioDriver();
    const director = new AudioDirector({ driver });
    director.dispose();
    expect(driver.calls).toContain('dispose');
    expect(director.playCue('ui.tap')).toBe(false);
    expect(await director.unlock()).toBe(false);
  });
});