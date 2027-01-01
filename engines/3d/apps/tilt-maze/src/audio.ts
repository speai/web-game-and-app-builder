// tilt-maze 音频装配：语义 cue → 原创程序化 MP3 + 2 首原创 BGM，统一经 @games3d/audio 的 AudioDirector 管理（静音 / 音量 / 切后台暂停 / 本地持久化）。

import { AudioDirector, FileAudioDriver, type AudioCue } from '@games3d/audio';
import type { SafeStorage } from '@games3d/platform';
import { BGM_URLS } from './options.js';

const AUDIO = './assets/audio/';

/** 41 个语义 cue 全部落到 17 个原创程序化音效文件（覆盖 AUDIO_CUES 全集，缺失会被单测/门禁抓到） */
export const CUE_URLS: Record<AudioCue, string> = {
  'ui.tap': `${AUDIO}sfx-ui-tap.mp3`,
  'ui.confirm': `${AUDIO}sfx-ui-confirm.mp3`,
  'ui.cancel': `${AUDIO}sfx-ui-cancel.mp3`,
  'ui.toggle': `${AUDIO}sfx-ui-toggle.mp3`,
  'ui.error': `${AUDIO}sfx-ui-error.mp3`,
  'ui.countdown': `${AUDIO}sfx-ui-countdown.mp3`,
  'ui.go': `${AUDIO}sfx-ui-go.mp3`,
  'ui.win': `${AUDIO}sfx-ui-win.mp3`,
  'ui.lose': `${AUDIO}sfx-ui-lose.mp3`,
  'ui.unlock': `${AUDIO}sfx-ui-confirm.mp3`,
  'game.score': `${AUDIO}sfx-game-star.mp3`,
  'game.combo': `${AUDIO}sfx-game-goal.mp3`,
  'game.combo-break': `${AUDIO}sfx-game-fall.mp3`,
  'game.coin': `${AUDIO}sfx-game-star.mp3`,
  'game.jump': `${AUDIO}sfx-game-flipper.mp3`,
  'game.land': `${AUDIO}sfx-game-bounce.mp3`,
  'game.slide': `${AUDIO}sfx-game-flipper.mp3`,
  'game.dash': `${AUDIO}sfx-game-goal.mp3`,
  'game.hit': `${AUDIO}sfx-game-mover-hit.mp3`,
  'game.hurt': `${AUDIO}sfx-game-fall.mp3`,
  'game.shield': `${AUDIO}sfx-ui-toggle.mp3`,
  'game.powerup': `${AUDIO}sfx-game-goal.mp3`,
  'game.powerdown': `${AUDIO}sfx-ui-cancel.mp3`,
  'game.freeze': `${AUDIO}sfx-ui-toggle.mp3`,
  'game.bounce': `${AUDIO}sfx-game-bounce.mp3`,
  'game.splash': `${AUDIO}sfx-game-fall.mp3`,
  'obj.wood-hit': `${AUDIO}sfx-game-bounce.mp3`,
  'obj.wood-break': `${AUDIO}sfx-game-mover-hit.mp3`,
  'obj.glass-hit': `${AUDIO}sfx-ui-toggle.mp3`,
  'obj.glass-break': `${AUDIO}sfx-game-mover-hit.mp3`,
  'obj.metal-hit': `${AUDIO}sfx-game-mover-hit.mp3`,
  'obj.bomb': `${AUDIO}sfx-game-fall.mp3`,
  'obj.explosion': `${AUDIO}sfx-game-mover-hit.mp3`,
  'obj.magnet': `${AUDIO}sfx-game-star.mp3`,
  'obj.spring': `${AUDIO}sfx-game-flipper.mp3`,
  'obj.switch': `${AUDIO}sfx-game-flipper.mp3`,
  'obj.door-open': `${AUDIO}sfx-game-flipper.mp3`,
  'obj.door-close': `${AUDIO}sfx-game-flipper.mp3`,
  'sport.whistle': `${AUDIO}sfx-game-timeup.mp3`,
  'sport.crowd-cheer': `${AUDIO}sfx-ui-win.mp3`,
  'sport.air-horn': `${AUDIO}sfx-game-timeup.mp3`,
  'sport.ball-swish': `${AUDIO}sfx-game-bounce.mp3`,
  'sport.ball-rim': `${AUDIO}sfx-game-bounce.mp3`,
  'sport.strike': `${AUDIO}sfx-game-mover-hit.mp3`,
  'sport.spare': `${AUDIO}sfx-game-level-clear.mp3`,
  'beat.perfect': `${AUDIO}sfx-game-star.mp3`,
  'beat.good': `${AUDIO}sfx-ui-toggle.mp3`,
  'beat.miss': `${AUDIO}sfx-ui-error.mp3`,
};

export interface AppAudio {
  director: AudioDirector;
  driver: FileAudioDriver;
  unlockAndPreload(): Promise<boolean>;
}

export function createAppAudio(storage: SafeStorage, extraBgmUrl?: string): AppAudio {
  const driver = new FileAudioDriver({ cueUrls: CUE_URLS });
  const kv = {
    getItem: (key: string): string | null => storage.getString(key),
    setItem: (key: string, value: string): void => {
      storage.setString(key, value);
    },
  };
  const director = new AudioDirector({ driver, storage: kv, prefix: 'tm.audio.' });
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
            if (ok) {
              await driver.preload([...uniqueSfx, BGM_URLS.garden, BGM_URLS.cosmic, ...(extraBgmUrl ? [extraBgmUrl] : [])]);
            }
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