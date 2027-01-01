#!/usr/bin/env node
// 四款 F1 旗舰的统一登记表（0.8.0）：Studio 构建 / 页面发布 / e2e / budget 都从这里取路径与元数据，
// 新增旗舰时只改这一处 + packages/studio-core/src/templates.ts。

import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(here, '..');

/** @typedef {{ slug: string, name: string, nameEn: string, order: number, appDir: string, distDir: string, shot: string, category: string }} FlagshipEntry */

/** @type {readonly FlagshipEntry[]} */
export const FLAGSHIPS = [
  {
    slug: 'lane-runner',
    name: '车道疾跑',
    nameEn: 'Lane Runner 3D',
    order: 1,
    appDir: 'apps/lane-runner',
    distDir: 'apps/lane-runner/dist',
    shot: 'docs/shots/lane-runner/390x844-ultra.png',
    category: 'run',
  },
  {
    slug: 'tilt-maze',
    name: '倾斜迷宫',
    nameEn: 'Tilt Maze 3D',
    order: 2,
    appDir: 'apps/tilt-maze',
    distDir: 'apps/tilt-maze/dist',
    shot: 'docs/shots/tilt-maze/390x844-ultra.png',
    category: 'puzzle',
  },
  {
    slug: 'whack3d',
    name: '地鼠三洞',
    nameEn: 'Whack 3D',
    order: 3,
    appDir: 'apps/whack3d',
    distDir: 'apps/whack3d/dist',
    shot: 'docs/shots/whack3d/390x844-ultra.png',
    category: 'arcade',
  },
  {
    slug: 'hoops',
    name: '投篮机',
    nameEn: 'Hoop Shot 3D',
    order: 4,
    appDir: 'apps/hoops',
    distDir: 'apps/hoops/dist',
    shot: 'docs/shots/hoops/01-390x844-ultra-street-aim.png',
    category: 'sports',
  },
  {
    slug: 'hop-platform',
    name: '高空跳台',
    nameEn: 'Sky Hopper 3D',
    order: 5,
    appDir: 'apps/hop-platform',
    distDir: 'apps/hop-platform/dist',
    shot: 'docs/shots/hop-platform/390x844-ultra.png',
    category: 'platformer',
  },
  {
    slug: 'match3-3d',
    name: '宝石三消',
    nameEn: 'Gem Match 3D',
    order: 6,
    appDir: 'apps/match3-3d',
    distDir: 'apps/match3-3d/dist',
    shot: 'docs/shots/match3-3d/390x844-ultra.png',
    category: 'puzzle',
  },
  {
    slug: 'sokoban3d',
    name: '立体推箱',
    nameEn: 'Box Push 3D',
    order: 7,
    appDir: 'apps/sokoban3d',
    distDir: 'apps/sokoban3d/dist',
    shot: 'docs/shots/sokoban3d/390x844-ultra.png',
    category: 'puzzle',
  },
  {
    slug: 'diorama',
    name: '小岛沙盘',
    nameEn: 'Tiny Isle 3D',
    order: 8,
    appDir: 'apps/diorama',
    distDir: 'apps/diorama/dist',
    shot: 'docs/shots/diorama/390x844-ultra.png',
    category: 'sandbox',
  },
  {
    slug: 'cube-turn',
    name: '方块转面',
    nameEn: 'Cube Turn 3D',
    order: 9,
    appDir: 'apps/cube-turn',
    distDir: 'apps/cube-turn/dist',
    shot: 'docs/shots/cube-turn/390x844-ultra.png',
    category: 'puzzle',
  },
  {
    slug: 'bowling',
    name: '保龄球道',
    nameEn: 'Strike Lane 3D',
    order: 10,
    appDir: 'apps/bowling',
    distDir: 'apps/bowling/dist',
    shot: 'docs/shots/bowling/390x844-ultra.png',
    category: 'sports',
  },
  {
    slug: 'escape-room',
    name: '密室开门',
    nameEn: 'One Room Out 3D',
    order: 11,
    appDir: 'apps/escape-room',
    distDir: 'apps/escape-room/dist',
    shot: 'docs/shots/escape-room/390x844-ultra.png',
    category: 'puzzle',
  },
  {
    slug: 'td3d',
    name: '立体塔防',
    nameEn: 'Tower Defense 3D',
    order: 12,
    appDir: 'apps/td3d',
    distDir: 'apps/td3d/dist',
    shot: 'docs/shots/td3d/390x844-ultra.png',
    category: 'strategy',
  },
  {
    slug: 'pool3d',
    name: '台球清台',
    nameEn: 'Pool Clear 3D',
    order: 13,
    appDir: 'apps/pool3d',
    distDir: 'apps/pool3d/dist',
    shot: 'docs/shots/pool3d/390x844-ultra.png',
    category: 'sports',
  },
  {
    slug: 'golf3d',
    name: '迷你高尔夫',
    nameEn: 'Mini Golf 3D',
    order: 14,
    appDir: 'apps/golf3d',
    distDir: 'apps/golf3d/dist',
    shot: 'docs/shots/golf3d/390x844-ultra.png',
    category: 'sports',
  },
  {
    slug: 'rhythm3d',
    name: '立体音轨',
    nameEn: 'Beat Lane',
    order: 15,
    appDir: 'apps/rhythm3d',
    distDir: 'apps/rhythm3d/dist',
    shot: 'docs/shots/rhythm3d/390x844-ultra.png',
    category: 'arcade',
  },
  {
    slug: 'room-decor',
    name: '房间装扮',
    nameEn: 'Cozy Room',
    order: 16,
    appDir: 'apps/room-decor',
    distDir: 'apps/room-decor/dist',
    shot: 'docs/shots/room-decor/390x844-ultra.png',
    category: 'arcade',
  },
  {
    slug: 'kart-lap',
    name: '迷你卡丁',
    nameEn: 'Kart Lap',
    order: 17,
    appDir: 'apps/kart-lap',
    distDir: 'apps/kart-lap/dist',
    shot: 'docs/shots/kart-lap/390x844-ultra.png',
    category: 'racing',
  },
  {
    slug: 'idle-mine3d',
    name: '放置小矿',
    nameEn: 'Idle Mine 3D',
    order: 18,
    appDir: 'apps/idle-mine3d',
    distDir: 'apps/idle-mine3d/dist',
    shot: 'docs/shots/idle-mine3d/390x844-ultra.png',
    category: 'arcade',
  },
  {
    slug: 'hidden3d',
    name: '找物房间',
    nameEn: 'Find It 3D',
    order: 19,
    appDir: 'apps/hidden3d',
    distDir: 'apps/hidden3d/dist',
    shot: 'docs/shots/hidden3d/390x844-ultra.png',
    category: 'puzzle',
  },
  {
    slug: 'rogue3d',
    name: '迷你肉鸽',
    nameEn: 'Rogue Cubes',
    order: 20,
    appDir: 'apps/rogue3d',
    distDir: 'apps/rogue3d/dist',
    shot: 'docs/shots/rogue3d/390x844-ultra.png',
    category: 'arcade',
  },
];

export const FLAGSHIP_SLUGS = FLAGSHIPS.map((f) => f.slug);

export function getFlagship(slug) {
  const hit = FLAGSHIPS.find((f) => f.slug === slug);
  if (!hit) throw new Error(`未知旗舰模板：${slug}（可选：${FLAGSHIP_SLUGS.join(' / ')}）`);
  return hit;
}

export function abs(rel) {
  return path.join(REPO_ROOT, rel);
}

export function flagshipPaths(entry) {
  return {
    appDir: abs(entry.appDir),
    distDir: abs(entry.distDir),
    shot: abs(entry.shot),
    bundleDir: abs(path.join('.studio-bundles', entry.slug)),
  };
}

export function assertBuilt(entry) {
  const p = flagshipPaths(entry);
  if (!existsSync(path.join(p.distDir, 'index.html'))) {
    throw new Error(`[flagship-registry] 缺少 ${entry.distDir}/index.html —— 先运行 npm run build:${entry.slug}`);
  }
  if (!existsSync(path.join(p.bundleDir, 'app.js')) || !existsSync(path.join(p.bundleDir, 'app.css'))) {
    throw new Error(`[flagship-registry] 缺少 .studio-bundles/${entry.slug}/app.{js,css} —— 先运行 npm run studio:bundles`);
  }
  return p;
}