// pool3d 音频装配：15 个语义 cue + 3 首主题 BGM（原创程序化合成），统一经 @games3d/audio 的 AudioDirector 管理。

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
  break: `${AUDIO}sfx-break.mp3`,
  cue: `${AUDIO}sfx-cue.mp3`,
  ball: `${AUDIO}sfx-ball.mp3`,
  cushion: `${AUDIO}sfx-cushion.mp3`,
  pocket: `${AUDIO}sfx-pocket.mp3`,
  scratch: `${AUDIO}sfx-scratch.mp3`,
  combo: `${AUDIO}sfx-combo.mp3`,
  tick: `${AUDIO}sfx-tick.mp3`,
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
  const director = new AudioDirector({ driver, storage: kv, prefix: 'pool3d.audio.' });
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
            if (ok) await driver.preload([...uniqueSfx, BGM_URLS.classic, BGM_URLS.neon, BGM_URLS.royal, ...(extraBgmUrl ? [extraBgmUrl] : [])]);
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
