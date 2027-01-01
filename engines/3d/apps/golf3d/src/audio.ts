// golf3d 音频装配：16 个语义 cue + 3 首世界 BGM（原创程序化合成），统一经 @games3d/audio 的 AudioDirector 管理。

import { AudioDirector, FileAudioDriver, type AudioCue } from '@games3d/audio';
import type { SafeStorage } from '@games3d/platform';
import { BGM_URLS } from './options.js';

const AUDIO = './assets/audio/';

export const CUE_URLS: Record<string, string> = {
  'ui.tap': `${AUDIO}sfx-ui-tap.mp3`,
  'ui.confirm': `${AUDIO}sfx-ui-confirm.mp3`,
  'ui.cancel': `${AUDIO}sfx-ui-cancel.mp3`,
  'ui.toggle': `${AUDIO}sfx-ui-toggle.mp3`,
  'ui.error': `${AUDIO}sfx-ui-error.mp3`,
  putt: `${AUDIO}sfx-putt.mp3`,
  wall: `${AUDIO}sfx-wall.mp3`,
  bumper: `${AUDIO}sfx-bumper.mp3`,
  sand: `${AUDIO}sfx-sand.mp3`,
  water: `${AUDIO}sfx-water.mp3`,
  boost: `${AUDIO}sfx-boost.mp3`,
  cup: `${AUDIO}sfx-cup.mp3`,
  ace: `${AUDIO}sfx-ace.mp3`,
  birdie: `${AUDIO}sfx-birdie.mp3`,
  win: `${AUDIO}sfx-win.mp3`,
  lose: `${AUDIO}sfx-lose.mp3`,
};

export interface AppAudio {
  director: AudioDirector;
  driver: FileAudioDriver;
  unlockAndPreload(): Promise<boolean>;
}

export function createAppAudio(storage: SafeStorage, extraBgmUrl?: string): AppAudio {
  const driver = new FileAudioDriver({ cueUrls: CUE_URLS as Partial<Record<AudioCue, string>> });
  const kv = {
    getItem: (key: string): string | null => storage.getString(key),
    setItem: (key: string, value: string): void => {
      storage.setString(key, value);
    },
  };
  const director = new AudioDirector({ driver, storage: kv, prefix: 'golf3d.audio.' });
  let preloadPromise: Promise<boolean> | null = null;
  const uniqueSfx = [...new Set(Object.values(CUE_URLS))];
  return {
    director,
    driver,
    unlockAndPreload(): Promise<boolean> {
      if (!preloadPromise) {
        preloadPromise = (async () => {
          try {
            const ok = await director.unlock();
            if (ok) await driver.preload([...uniqueSfx, BGM_URLS.garden, BGM_URLS.island, BGM_URLS.space, ...(extraBgmUrl ? [extraBgmUrl] : [])]);
            return ok;
          } catch {
            return false;
          }
        })();
      }
      return preloadPromise;
    },
  };
}