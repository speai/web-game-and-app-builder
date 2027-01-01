// 音频接线：FileAudioDriver（真实 MP3：2 首 BGM + 24 个 SFX）+ AudioDirector（静音 / 音量 / 切后台暂停）。

import { AudioDirector, FileAudioDriver } from '@games3d/audio';
import type { SafeStorage } from '@games3d/platform';
import { CUE_URLS, allAudioUrls } from './options.js';

export interface AppAudio {
  director: AudioDirector;
  driver: FileAudioDriver;
  /** 预热全部音频（必须在 unlock 之后调用，解码需要 AudioContext） */
  preload(): Promise<number>;
  /** 首次用户手势：解锁并开始预解码 */
  unlockAndPreload(): Promise<boolean>;
}

export function createAppAudio(storage: SafeStorage, extraBgmUrl?: string): AppAudio {
  const driver = new FileAudioDriver({ cueUrls: CUE_URLS, fallbackSynth: true });
  const director = new AudioDirector({
    driver,
    storage: {
      getItem: (key) => storage.getString(`audio.${key}`),
      setItem: (key, value) => {
        storage.setString(`audio.${key}`, value);
      },
    },
    prefix: 'g3d.lane-runner.',
  });

  let preloadPromise: Promise<number> | null = null;
  const preload = (): Promise<number> => {
    if (!preloadPromise) preloadPromise = driver.preload(extraBgmUrl ? [...allAudioUrls(), extraBgmUrl] : allAudioUrls()).catch(() => 0);
    return preloadPromise;
  };

  let unlockPromise: Promise<boolean> | null = null;
  const unlockAndPreload = (): Promise<boolean> => {
    if (!unlockPromise) {
      unlockPromise = director
        .unlock()
        .then((ok) => {
          if (ok) void preload();
          return ok;
        })
        .catch(() => false);
    }
    return unlockPromise;
  };

  return { director, driver, preload, unlockAndPreload };
}