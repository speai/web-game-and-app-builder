// sokoban3d 音频装配：AudioCue 全集 → 原创程序化 MP3（20 个）+ 3 首原创 BGM，经 @games3d/audio 的 AudioDirector 统一管理。

import { AudioDirector, FileAudioDriver, type AudioCue } from '@games3d/audio';
import type { SafeStorage } from '@games3d/platform';
import { BGM_URLS } from './options.js';

const S = './assets/audio/sfx/';

export const CUE_URLS: Record<AudioCue, string> = {
  'ui.tap': `${S}click.mp3`,
  'ui.confirm': `${S}confirm.mp3`,
  'ui.cancel': `${S}back.mp3`,
  'ui.toggle': `${S}pause.mp3`,
  'ui.error': `${S}blocked.mp3`,
  'ui.countdown': `${S}countdown.mp3`,
  'ui.go': `${S}go.mp3`,
  'ui.win': `${S}levelClear.mp3`,
  'ui.lose': `${S}levelFail.mp3`,
  'ui.unlock': `${S}newRecord.mp3`,
  'game.score': `${S}place.mp3`,
  'game.combo': `${S}chapterShift.mp3`,
  'game.combo-break': `${S}blocked.mp3`,
  'game.coin': `${S}place.mp3`,
  'game.jump': `${S}step.mp3`,
  'game.land': `${S}step.mp3`,
  'game.slide': `${S}push.mp3`,
  'game.dash': `${S}push.mp3`,
  'game.hit': `${S}push.mp3`,
  'game.hurt': `${S}blocked.mp3`,
  'game.shield': `${S}hint.mp3`,
  'game.powerup': `${S}dailyDone.mp3`,
  'game.powerdown': `${S}reset.mp3`,
  'game.freeze': `${S}undo.mp3`,
  'game.bounce': `${S}blocked.mp3`,
  'game.splash': `${S}push.mp3`,
  'obj.wood-hit': `${S}push.mp3`,
  'obj.wood-break': `${S}place.mp3`,
  'obj.glass-hit': `${S}step.mp3`,
  'obj.glass-break': `${S}place.mp3`,
  'obj.metal-hit': `${S}push.mp3`,
  'obj.bomb': `${S}place.mp3`,
  'obj.explosion': `${S}place.mp3`,
  'obj.magnet': `${S}hint.mp3`,
  'obj.spring': `${S}undo.mp3`,
  'obj.switch': `${S}confirm.mp3`,
  'obj.door-open': `${S}chapterShift.mp3`,
  'obj.door-close': `${S}back.mp3`,
  'sport.whistle': `${S}movesOut.mp3`,
  'sport.crowd-cheer': `${S}levelClear.mp3`,
  'sport.air-horn': `${S}go.mp3`,
  'sport.ball-swish': `${S}place.mp3`,
  'sport.ball-rim': `${S}blocked.mp3`,
  'sport.strike': `${S}place.mp3`,
  'sport.spare': `${S}dailyDone.mp3`,
  'beat.perfect': `${S}dailyDone.mp3`,
  'beat.good': `${S}place.mp3`,
  'beat.miss': `${S}blocked.mp3`,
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
  const director = new AudioDirector({ driver, storage: kv, prefix: 'sokoban3d.audio.' });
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
            if (ok) await driver.preload([...uniqueSfx, BGM_URLS.cabin, BGM_URLS.garden, BGM_URLS.igloo, ...(extraBgmUrl ? [extraBgmUrl] : [])]);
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