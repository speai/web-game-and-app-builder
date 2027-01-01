import '@games/ui/tokens.css';
import '@games/ui/ui.css';
import './style.css';

import brandConfig from '../game.config.json';
import type { BrandConfig } from '@games/ui';
import { bootQuizMedia, type GameQuizMediaOptions } from './boot';
import { SHELL_QUIZ_MEDIA } from './shell';

const brand = brandConfig as BrandConfig;
const game = (brandConfig as { game?: GameQuizMediaOptions }).game;

const root = document.getElementById('game-root') ?? document.body;
root.innerHTML = SHELL_QUIZ_MEDIA;
try {
  bootQuizMedia({ brand, game });
} catch (error) {
  console.error('[quiz-media] failed to boot', error);
}