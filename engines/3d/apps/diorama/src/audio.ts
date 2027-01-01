// diorama 音频装配：AudioCue 全集 → 原创程序化 MP3（16 个）+ 3 首原创 BGM，经 @games3d/audio 的 AudioDirector 统一管理。

import { AudioDirector, FileAudioDriver, type AudioCue } from '@games3d/audio';
import type { SafeStorage } from '@games3d/platform';
import { BGM_URLS } from './options.js';

const S = './assets/audio/sfx/';

export const CUE_URLS: Record<AudioCue, string> = {
  'ui.tap': `${S}click.mp3`,
  'ui.confirm': `${S}confirm.mp3`,
  'ui.cancel': `${S}back.mp3`,
  'ui.toggle': `${S}click.mp3`,
  'ui.error': `${S}invalid.mp3`,
  'ui.countdown': `${S}click.mp3`,
  'ui.go': `${S}confirm.mp3`,
  'ui.win': `${S}star.mp3`,
  'ui.lose': `${S}invalid.mp3`,
  'ui.unlock': `${S}themeDone.mp3`,
  'game.score': `${S}place.mp3`,
  'game.combo': `${S}star.mp3`,
  'game.combo-break': `${S}invalid.mp3`,
  'game.coin': `${S}star.mp3`,
  'game.jump': `${S}place.mp3`,
  'game.land': `${S}place.mp3`,
  'game.slide': `${S}rotate.mp3`,
  'game.dash': `${S}rotate.mp3`,
  'game.hit': `${S}remove.mp3`,
  'game.hurt': `${S}invalid.mp3`,
  'game.shield': `${S}time.mp3`,
  'game.powerup': `${S}themeDone.mp3`,
  'game.powerdown': `${S}undo.mp3`,
  'game.freeze': `${S}weather.mp3`,
  'game.bounce': `${S}invalid.mp3`,
  'game.splash': `${S}weather.mp3`,
  'obj.wood-hit': `${S}place.mp3`,
  'obj.wood-break': `${S}remove.mp3`,
  'obj.glass-hit': `${S}rotate.mp3`,
  'obj.glass-break': `${S}remove.mp3`,
  'obj.metal-hit': `${S}click.mp3`,
  'obj.bomb': `${S}themeDone.mp3`,
  'obj.explosion': `${S}reset.mp3`,
  'obj.magnet': `${S}redo.mp3`,
  'obj.spring': `${S}undo.mp3`,
  'obj.switch': `${S}confirm.mp3`,
  'obj.door-open': `${S}confirm.mp3`,
  'obj.door-close': `${S}back.mp3`,
  'sport.whistle': `${S}confirm.mp3`,
  'sport.crowd-cheer': `${S}star.mp3`,
  'sport.air-horn': `${S}confirm.mp3`,
  'sport.ball-swish': `${S}place.mp3`,
  'sport.ball-rim': `${S}invalid.mp3`,
  'sport.strike': `${S}share.mp3`,
  'sport.spare': `${S}redo.mp3`,
  'beat.perfect': `${S}photo.mp3`,
  'beat.good': `${S}place.mp3`,
  'beat.miss': `${S}invalid.mp3`,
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
  const director = new AudioDirector({ driver, storage: kv, prefix: 'diorama.audio.' });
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
            if (ok) await driver.preload([...uniqueSfx, BGM_URLS.isle, BGM_URLS.dusk, BGM_URLS.daily, ...(extraBgmUrl ? [extraBgmUrl] : [])]);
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