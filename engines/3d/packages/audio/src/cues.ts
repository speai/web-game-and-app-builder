// 音频语义 cue 清单（≥36）：模板只认语义 cue，不直接写文件名；音色包由 @games3d/audio 或资源包提供。

export const AUDIO_CUES = [
  // UI（10）
  'ui.tap',
  'ui.confirm',
  'ui.cancel',
  'ui.toggle',
  'ui.error',
  'ui.countdown',
  'ui.go',
  'ui.win',
  'ui.lose',
  'ui.unlock',
  // 核心玩法（16）
  'game.score',
  'game.combo',
  'game.combo-break',
  'game.coin',
  'game.jump',
  'game.land',
  'game.slide',
  'game.dash',
  'game.hit',
  'game.hurt',
  'game.shield',
  'game.powerup',
  'game.powerdown',
  'game.freeze',
  'game.bounce',
  'game.splash',
  // 物性 / 机关（12）
  'obj.wood-hit',
  'obj.wood-break',
  'obj.glass-hit',
  'obj.glass-break',
  'obj.metal-hit',
  'obj.bomb',
  'obj.explosion',
  'obj.magnet',
  'obj.spring',
  'obj.switch',
  'obj.door-open',
  'obj.door-close',
  // 体育 / 节奏 / 结算（10）
  'sport.whistle',
  'sport.crowd-cheer',
  'sport.air-horn',
  'sport.ball-swish',
  'sport.ball-rim',
  'sport.strike',
  'sport.spare',
  'beat.perfect',
  'beat.good',
  'beat.miss',
] as const;

export type AudioCue = (typeof AUDIO_CUES)[number];

export function isAudioCue(value: string): value is AudioCue {
  return (AUDIO_CUES as readonly string[]).includes(value);
}