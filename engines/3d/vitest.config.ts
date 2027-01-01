import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const pkg = (name: string): string => fileURLToPath(new URL(`./packages/${name}/src/index.ts`, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@games3d/core': pkg('core'),
      '@games3d/math3d': pkg('math3d'),
      '@games3d/render': pkg('render'),
      '@games3d/ui': pkg('ui'),
      '@games3d/platform': pkg('platform'),
      '@games3d/input': pkg('input'),
      '@games3d/audio': pkg('audio'),
      '@games3d/kernel-lane-runner': pkg('kernel-lane-runner'),
      '@games3d/physics3d': pkg('physics3d'),
      '@games3d/level': pkg('level'),
      '@games3d/kernel-tilt-maze': pkg('kernel-tilt-maze'),
      '@games3d/kernel-whack3d': pkg('kernel-whack3d'),
      '@games3d/ballistics': pkg('ballistics'),
      '@games3d/kernel-hoops': pkg('kernel-hoops'),
      '@games3d/kernel-sokoban3d': pkg('kernel-sokoban3d'),
      '@games3d/kernel-diorama': pkg('kernel-diorama'),
      '@games3d/kernel-cube-turn': pkg('kernel-cube-turn'),
      '@games3d/kernel-bowling': pkg('kernel-bowling'),
      '@games3d/kernel-escape-room': pkg('kernel-escape-room'),
      '@games3d/kernel-pool3d': pkg('kernel-pool3d'),
      '@games3d/kernel-golf3d': pkg('kernel-golf3d'),
      '@games3d/kernel-rhythm3d': pkg('kernel-rhythm3d'),
      '@games3d/kernel-room-decor': pkg('kernel-room-decor'),
      '@games3d/kernel-kart-lap': pkg('kernel-kart-lap'),
      '@games3d/kernel-idle-mine3d': pkg('kernel-idle-mine3d'),
      '@games3d/kernel-hidden3d': pkg('kernel-hidden3d'),
      '@games3d/kernel-rogue3d': pkg('kernel-rogue3d'),
      '@games3d/studio-core': pkg('studio-core'),
    },
  },
  test: {
    include: ['packages/*/test/**/*.test.ts'],
    environment: 'node',
  },
});


