// cube-turn 音频装配：AudioCue 全集 → 原创程序化 MP3（21 个）+ 3 首原创主题 BGM（gold / wood / crystal），经 @games3d/audio 的 AudioDirector 统一管理。

import { AudioDirector, FileAudioDriver, type AudioCue } from '@games3d/audio';
import type { SafeStorage } from '@games3d/platform';
import { BGM_URLS } from './options.js';

const S = './assets/audio/sfx/';

export const CUE_URLS: Record<AudioCue, string> = {
  'ui.tap': `${S}click.mp3`,
  'ui.confirm': `${S}confirm.mp3`,
  'ui.cancel': `${S}back.mp3`,
  'ui.toggle': `${S}pause.mp3`,
  'ui.error': `${S}invalid.mp3`,
  'ui.countdown': `${S}countdown.mp3`,
  'ui.go': `${S}go.mp3`,
  'ui.win': `${S}levelClear.mp3`,
  'ui.lose': `${S}levelFail.mp3`,
  'ui.unlock': `${S}newRecord.mp3`,
  'game.score': `${S}match.mp3`,
  'game.combo': `${S}matchBig.mp3`,
  'game.combo-break': `${S}invalid.mp3`,
  'game.coin': `${S}match.mp3`,
  'game.jump': `${S}swap.mp3`,
  'game.land': `${S}select.mp3`,
  'game.slide': `${S}shuffle.mp3`,
  'game.dash': `${S}specialLine.mp3`,
  'game.hit': `${S}match.mp3`,
  'game.hurt': `${S}invalid.mp3`,
  'game.shield': `${S}hint.mp3`,
  'game.powerup': `${S}specialRainbow.mp3`,
  'game.powerdown': `${S}invalid.mp3`,
  'game.freeze': `${S}shuffle.mp3`,
  'game.bounce': `${S}swap.mp3`,
  'game.splash': `${S}invalid.mp3`,
  'obj.wood-hit': `${S}select.mp3`,
  'obj.wood-break': `${S}matchBig.mp3`,
  'obj.glass-hit': `${S}select.mp3`,
  'obj.glass-break': `${S}specialLine.mp3`,
  'obj.metal-hit': `${S}swap.mp3`,
  'obj.bomb': `${S}specialBomb.mp3`,
  'obj.explosion': `${S}specialBomb.mp3`,
  'obj.magnet': `${S}hint.mp3`,
  'obj.spring': `${S}swap.mp3`,
  'obj.switch': `${S}confirm.mp3`,
  'obj.door-open': `${S}worldShift.mp3`,
  'obj.door-close': `${S}back.mp3`,
  'sport.whistle': `${S}timeout.mp3`,
  'sport.crowd-cheer': `${S}levelClear.mp3`,
  'sport.air-horn': `${S}go.mp3`,
  'sport.ball-swish': `${S}specialLine.mp3`,
  'sport.ball-rim': `${S}invalid.mp3`,
  'sport.strike': `${S}match.mp3`,
  'sport.spare': `${S}matchBig.mp3`,
  'beat.perfect': `${S}specialRainbow.mp3`,
  'beat.good': `${S}match.mp3`,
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
  const director = new AudioDirector({ driver, storage: kv, prefix: 'cube-turn.audio.' });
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
            if (ok) await driver.preload([...uniqueSfx, BGM_URLS.gold, BGM_URLS.wood, BGM_URLS.crystal, ...(extraBgmUrl ? [extraBgmUrl] : [])]);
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