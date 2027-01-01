// escape-room 音频装配：语义 cue → 原创程序化 MP3（25 个）+ 3 首主题 BGM，统一经 @games3d/audio 的 AudioDirector 管理。

import { AudioDirector, FileAudioDriver, type AudioCue } from '@games3d/audio';
import type { SafeStorage } from '@games3d/platform';
import { BGM_URLS } from './options.js';

const AUDIO = './assets/audio/';

/** 本模板自定义语义 cue（与 sfx-manifest.json 同名同义）；AudioDirector 只按字符串转发，运行时按同表取 URL。 */
export const CUE_URLS: Record<string, string> = {
  'ui.tap': `${AUDIO}sfx-ui-tap.mp3`,
  'ui.confirm': `${AUDIO}sfx-ui-confirm.mp3`,
  'ui.cancel': `${AUDIO}sfx-ui-cancel.mp3`,
  'ui.toggle': `${AUDIO}sfx-ui-toggle.mp3`,
  'ui.error': `${AUDIO}sfx-ui-error.mp3`,
  'ui.countdown': `${AUDIO}sfx-ui-countdown.mp3`,
  'ui.go': `${AUDIO}sfx-ui-go.mp3`,
  'ui.win': `${AUDIO}sfx-ui-win.mp3`,
  'ui.lose': `${AUDIO}sfx-ui-lose.mp3`,
  'game.clue': `${AUDIO}sfx-game-clue.mp3`,
  'game.pickup': `${AUDIO}sfx-game-pickup.mp3`,
  'game.use': `${AUDIO}sfx-game-use.mp3`,
  'game.switch': `${AUDIO}sfx-game-switch.mp3`,
  'game.switch-wrong': `${AUDIO}sfx-game-switch-wrong.mp3`,
  'game.switch-solved': `${AUDIO}sfx-game-switch-solved.mp3`,
  'game.dial-tick': `${AUDIO}sfx-game-dial-tick.mp3`,
  'game.dial-ok': `${AUDIO}sfx-game-dial-ok.mp3`,
  'game.dial-wrong': `${AUDIO}sfx-game-dial-wrong.mp3`,
  'game.door-locked': `${AUDIO}sfx-game-door-locked.mp3`,
  'game.door-open': `${AUDIO}sfx-game-door-open.mp3`,
  'game.hint': `${AUDIO}sfx-game-hint.mp3`,
  'game.tick': `${AUDIO}sfx-game-tick.mp3`,
  'game.win': `${AUDIO}sfx-game-win.mp3`,
  'game.lose': `${AUDIO}sfx-game-lose.mp3`,
  'game.blocked': `${AUDIO}sfx-game-blocked.mp3`,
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
  const director = new AudioDirector({ driver, storage: kv, prefix: 'escape-room.audio.' });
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
            if (ok) await driver.preload([...uniqueSfx, BGM_URLS.study, BGM_URLS.lab, BGM_URLS.cabin, ...(extraBgmUrl ? [extraBgmUrl] : [])]);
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