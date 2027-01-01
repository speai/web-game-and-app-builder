import '@games/ui/tokens.css';
import '@games/ui/ui.css';
import './style.css';

import brandConfig from '../game.config.json';
import type { BrandConfig } from '@games/ui';
import { bootKidsPuzzle, type GameKidsPuzzleOptions } from './boot';
import { SHELL_KIDS_PUZZLE } from './shell';

const brand = brandConfig as BrandConfig;
const game = (brandConfig as { game?: GameKidsPuzzleOptions }).game;

const root = document.getElementById('game-root') ?? document.body;
root.innerHTML = SHELL_KIDS_PUZZLE;
try {
  bootKidsPuzzle({ brand, game });
} catch (error) {
  console.error('[kids-puzzle] failed to boot', error);
}