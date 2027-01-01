import '@games/ui/tokens.css';
import '@games/ui/ui.css';
import './style.css';

import brandConfig from '../game.config.json';
import type { BrandConfig } from '@games/ui';
import { bootKidsLiteracy, type GameKidsLiteracyOptions } from './boot';
import { SHELL_KIDS_LITERACY } from './shell';

const brand = brandConfig as BrandConfig;
const game = (brandConfig as { game?: GameKidsLiteracyOptions }).game;

const root = document.getElementById('game-root') ?? document.body;
root.innerHTML = SHELL_KIDS_LITERACY;
try {
  bootKidsLiteracy({ brand, game });
} catch (error) {
  console.error('[kids-literacy] failed to boot', error);
}