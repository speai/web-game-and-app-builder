import '@games/ui/tokens.css';
import '@games/ui/ui.css';
import './style.css';

import brandConfig from '../game.config.json';
import type { BrandConfig } from '@games/ui';
import { bootGadgetBrain, type GameGadgetBrainOptions } from './boot';
import { SHELL_GADGET_BRAIN } from './shell';

const brand = brandConfig as BrandConfig;
const game = (brandConfig as { game?: GameGadgetBrainOptions }).game;

const root = document.getElementById('game-root') ?? document.body;
root.innerHTML = SHELL_GADGET_BRAIN;
try {
  bootGadgetBrain({ brand, game });
} catch (error) {
  console.error('[gadget-brain] failed to boot', error);
}