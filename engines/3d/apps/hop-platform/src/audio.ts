// hop-platform 音频装配：AudioCue 全集 → 原创程序化 MP3（20 个）+ 3 首原创 BGM，经 @games3d/audio 的 AudioDirector 统一管理。

import { AudioDirector, FileAudioDriver, type AudioCue } from '@games3d/audio';
import type { SafeStorage } from '@games3d/platform';
import { BGM_URLS } from './options.js';

const S = './assets/audio/sfx/';

export const CUE_URLS: Record<AudioCue, string> = {
  'ui.tap': `${S}click.mp3`,
  'ui.confirm': `${S}confirm.mp3`,
  'ui.cancel': `${S}back.mp3`,
  'ui.toggle': `${S}pause.mp3`,
  'ui.error': `${S}levelFail.mp3`,
  'ui.countdown': `${S}countdown.mp3`,
  'ui.go': `${S}go.mp3`,
  'ui.win': `${S}levelClear.mp3`,
  'ui.lose': `${S}levelFail.mp3`,
  'ui.unlock': `${S}starAll.mp3`,
  'game.score': `${S}star.mp3`,
  'game.combo': `${S}newRecord.mp3`,
  'game.combo-break': `${S}fall.mp3`,
  'game.coin': `${S}star.mp3`,
  'game.jump': `${S}jump.mp3`,
  'game.land': `${S}land.mp3`,
  'game.slide': `${S}worldShift.mp3`,
  'game.dash': `${S}doubleJump.mp3`,
  'game.hit': `${S}land.mp3`,
  'game.hurt': `${S}fall.mp3`,
  'game.shield': `${S}star.mp3`,
  'game.powerup': `${S}respawn.mp3`,
  'game.powerdown': `${S}pause.mp3`,
  'game.freeze': `${S}pause.mp3`,
  'game.bounce': `${S}spring.mp3`,
  'game.splash': `${S}fall.mp3`,
  'obj.wood-hit': `${S}land.mp3`,
  'obj.wood-break': `${S}goal.mp3`,
  'obj.glass-hit': `${S}star.mp3`,
  'obj.glass-break': `${S}starAll.mp3`,
  'obj.metal-hit': `${S}spring.mp3`,
  'obj.bomb': `${S}timeout.mp3`,
  'obj.explosion': `${S}goal.mp3`,
  'obj.magnet': `${S}star.mp3`,
  'obj.spring': `${S}spring.mp3`,
  'obj.switch': `${S}confirm.mp3`,
  'obj.door-open': `${S}worldShift.mp3`,
  'obj.door-close': `${S}back.mp3`,
  'sport.whistle': `${S}timeout.mp3`,
  'sport.crowd-cheer': `${S}levelClear.mp3`,
  'sport.air-horn': `${S}go.mp3`,
  'sport.ball-swish': `${S}doubleJump.mp3`,
  'sport.ball-rim': `${S}land.mp3`,
  'sport.strike': `${S}star.mp3`,
  'sport.spare': `${S}confirm.mp3`,
  'beat.perfect': `${S}starAll.mp3`,
  'beat.good': `${S}star.mp3`,
  'beat.miss': `${S}fall.mp3`,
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
  const director = new AudioDirector({ driver, storage: kv, prefix: 'hop-platform.audio.' });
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
            if (ok) await driver.preload([...uniqueSfx, BGM_URLS.garden, BGM_URLS.cloud, BGM_URLS.night, ...(extraBgmUrl ? [extraBgmUrl] : [])]);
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