// td3d 音频装配：22 个语义 cue + 3 首主题 BGM（原创程序化合成），统一经 @games3d/audio 的 AudioDirector 管理。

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
  'wave.start': `${AUDIO}sfx-wave-start.mp3`,
  'wave.clear': `${AUDIO}sfx-wave-clear.mp3`,
  'wave.boss': `${AUDIO}sfx-wave-boss.mp3`,
  'build': `${AUDIO}sfx-build.mp3`,
  'upgrade': `${AUDIO}sfx-upgrade.mp3`,
  'sell': `${AUDIO}sfx-sell.mp3`,
  'gold': `${AUDIO}sfx-gold.mp3`,
  'arrow': `${AUDIO}sfx-arrow.mp3`,
  'cannon': `${AUDIO}sfx-cannon.mp3`,
  'frost': `${AUDIO}sfx-frost.mp3`,
  'tesla': `${AUDIO}sfx-tesla.mp3`,
  'flame': `${AUDIO}sfx-flame.mp3`,
  'hit': `${AUDIO}sfx-hit.mp3`,
  'enemy.die': `${AUDIO}sfx-enemy-die.mp3`,
  'leak': `${AUDIO}sfx-leak.mp3`,
  'victory': `${AUDIO}sfx-victory.mp3`,
  'defeat': `${AUDIO}sfx-defeat.mp3`,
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
  const director = new AudioDirector({ driver, storage: kv, prefix: 'td3d.audio.' });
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
            if (ok) await driver.preload([...uniqueSfx, BGM_URLS.grass, BGM_URLS.snow, BGM_URLS.lava, ...(extraBgmUrl ? [extraBgmUrl] : [])]);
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