#!/usr/bin/env node
/**
 * 2D 全面 AI 化 · L1 循环 BGM 映射（跨引擎复用 3D 已入库 BGM）。
 *
 * 策略：不重复生成 123 首 2D 专属 BGM；按模板语义从 3D 素材库已入库的
 * ACE-Step 1.5 XL Turbo（MIT，零附加条件）55 首 + 程序化原创 3 首（CC0）中挑选，
 * 文件只保留一份，Asset Forge 目录里对应 BGM 的 usedBy 追加 `2d:<slug>`。
 *
 * 用法：
 *   node scripts/build-2d-bgm-map.mjs           生成 library/2d/bgm-map.json
 *   node scripts/build-2d-bgm-map.mjs --check   校验映射完整、BGM 在 assetforge 目录中
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog', 'catalog.json'), 'utf8'));
const AF = JSON.parse(fs.readFileSync(path.join(ROOT, 'assetforge', 'catalog.json'), 'utf8'));
const OUT = path.join(ROOT, 'library', '2d', 'bgm-map.json');
const checkMode = process.argv.includes('--check');

/** slug → assetforge BGM asset id（人工按语义策展）。 */
const PICK = {
  // 数字合并（5）
  '2048': '3d:match3-3d:bgm-candy',
  '2248': '3d:hop-platform:bgm-cloud',
  'merge-orders': '3d:whack3d:bgm-kitchen-swing',
  'merge-board': '3d:sokoban3d:bgm-cabin',
  'merge-rush': '3d:hop-platform:bgm-garden',
  // 街机反应（35）
  whack: '3d:whack3d:bgm-garden-bounce',
  snake: '3d:rhythm3d:bgm-neon-pulse',
  dodge: '3d:lane-runner:bgm-neon-drive',
  breakout: '3d:bowling:bgm-neon-strike',
  shooter: '3d:bowling:bgm-space-orbit',
  bubble: '3d:match3-3d:bgm-candy',
  runner: '3d:kart-lap:bgm-neon-pulse',
  'physics-slingshot': '3d:td3d:bgm-grass',
  'arcade-slice': '3d:whack3d:bgm-kitchen-swing',
  'arcade-jump': '3d:hop-platform:bgm-cloud',
  'arcade-pong': '3d:bowling:bgm-neon-strike',
  'physics-hoop': '3d:hoops:bgm-street-neon',
  'arcade-stack': '3d:cube-turn:bgm-crystal',
  'physics-pool': '3d:pool3d:bgm-classic',
  'physics-golf': '3d:golf3d:bgm-garden',
  'physics-soccer': '3d:hoops:bgm-park-carnival',
  'physics-darts': '3d:bowling:bgm-wood-lounge',
  'casual-skip': '3d:golf3d:bgm-island',
  'rhythm-piano': '3d:rhythm3d:bgm-starlight-rush',
  'arcade-jet': '3d:golf3d:bgm-space',
  'arcade-gravity': '3d:tilt-maze:bgm-cosmic-drift',
  'arcade-glider': '3d:hop-platform:bgm-cloud',
  'arcade-tower': '3d:cube-turn:bgm-wood',
  'arcade-grow': '3d:hidden3d:bgm-sub-dive',
  'arcade-gates': '3d:kart-lap:bgm-frost-drift',
  'rhythm-tap': '3d:rhythm3d:bgm-cyber-drift',
  'arcade-boxer': '3d:hoops:bgm-street-neon',
  'arcade-claw': '3d:hoops:bgm-park-carnival',
  'physics-balance': '3d:golf3d:bgm-space',
  'arcade-pinball': '3d:bowling:bgm-neon-strike',
  'arcade-racer': '3d:kart-lap:bgm-neon-pulse',
  'arcade-platformer': '3d:hop-platform:bgm-garden',
  'rhythm-tiles': '3d:rhythm3d:bgm-starlight-rush',
  'arcade-bike': '3d:kart-lap:bgm-coast-breeze',
  'tower-maze': '3d:td3d:bgm-snow',
  'roguelike-archer': '3d:td3d:bgm-grass',
  // 网格益智（34）
  water: '3d:sokoban3d:bgm-garden',
  sudoku: '3d:match3-3d:bgm-night',
  mines: '3d:escape-room:bgm-study',
  memory: '3d:cube-turn:bgm-gold',
  'box-push': '3d:sokoban3d:bgm-cabin',
  pipe: '3d:sokoban3d:bgm-garden',
  block: '3d:cube-turn:bgm-wood',
  link: '3d:match3-3d:bgm-candy',
  match3: '3d:match3-3d:bgm-ice',
  'grid-nonogram': '3d:sokoban3d:bgm-igloo',
  'grid-slide': '3d:cube-turn:bgm-wood',
  'gadget-hidden': '3d:hidden3d:bgm-attic-musicbox',
  'roguelike-grid': '3d:rogue3d:bgm-dungeon-march',
  'story-chat': '3d:escape-room:bgm-study',
  'gadget-spot': '3d:match3-3d:bgm-ice',
  'grid-maze': '3d:tilt-maze:bgm-garden-waltz',
  'grid-peg': '3d:cube-turn:bgm-gold',
  'grid-path': '3d:golf3d:bgm-island',
  'grid-laser': '3d:escape-room:bgm-lab',
  'grid-fall': '3d:match3-3d:bgm-ice',
  'grid-arrow': '3d:cube-turn:bgm-crystal',
  'grid-pop': '3d:match3-3d:bgm-candy',
  'grid-columns': '3d:cube-turn:bgm-crystal',
  'grid-triple': '3d:match3-3d:bgm-candy',
  'grid-lines': '3d:sokoban3d:bgm-garden',
  'grid-hex-block': '3d:cube-turn:bgm-crystal',
  'grid-tangram': '3d:cube-turn:bgm-wood',
  'grid-dots': '3d:sokoban3d:bgm-garden',
  'grid-loop': '3d:cube-turn:bgm-gold',
  'cards-24': '3d:escape-room:bgm-study',
  'physics-pin': '3d:sokoban3d:bgm-cabin',
  'physics-draw': '3d:golf3d:bgm-garden',
  'physics-screw': '3d:cube-turn:bgm-wood',
  'gadget-room': '3d:escape-room:bgm-cabin',
  // 棋类对弈（7）
  gomoku: '3d:cube-turn:bgm-wood',
  solitaire: '3d:room-decor:bgm-cream-morning',
  'board-reversi': '3d:cube-turn:bgm-gold',
  'board-battleship': '3d:pool3d:bgm-classic',
  'board-checkers': '3d:cube-turn:bgm-wood',
  'board-dice': '3d:pool3d:bgm-royal',
  'board-bingo': '3d:hoops:bgm-park-carnival',
  // 问答知识（17）
  idiom: '3d:rogue3d:bgm-library-secrets',
  trivia: '3d:escape-room:bgm-study',
  'word-guess': '3d:sokoban3d:bgm-igloo',
  'quiz-math': '3d:cube-turn:bgm-crystal',
  'quiz-cards': '3d:hidden3d:bgm-attic-musicbox',
  'quiz-typing': '3d:rhythm3d:bgm-neon-pulse',
  'quiz-chain': '3d:rogue3d:bgm-library-secrets',
  'word-search': '3d:hidden3d:bgm-attic-musicbox',
  'word-cross': '3d:escape-room:bgm-study',
  'quiz-hanzi': '3d:hidden3d:bgm-toys-march',
  'quiz-duo': '3d:hoops:bgm-park-carnival',
  'kids-math': '3d:whack3d:bgm-garden-bounce',
  'quiz-daily': '3d:diorama:bgm-daily',
  'quiz-language': '3d:room-decor:bgm-sage-garden',
  'quiz-media': '3d:hidden3d:bgm-sub-dive',
  'gadget-brain': '3d:escape-room:bgm-lab',
  'kids-literacy': '3d:whack3d:bgm-kitchen-swing',
  // 休闲创意（25）
  idle: '3d:diorama:bgm-daily',
  'fruit-merge': '3d:match3-3d:bgm-candy',
  'tower-defense': '3d:td3d:bgm-grass',
  'cards-roguelike': '3d:rogue3d:bgm-dungeon-march',
  'idle-miner': '3d:idle-mine3d:bgm-gold-gulch',
  'sim-farm': '3d:hop-platform:bgm-garden',
  'rhythm-memory': '3d:rhythm3d:bgm-starlight-rush',
  'story-choices': '3d:diorama:bgm-dusk',
  'sim-cafe': '3d:room-decor:bgm-cream-morning',
  'casual-flip': '3d:whack3d:bgm-garden-bounce',
  'sim-fishing': '3d:room-decor:bgm-sage-garden',
  'grid-color': '3d:room-decor:bgm-dusk-lounge',
  'gadget-scratch': '3d:cube-turn:bgm-wood',
  'gadget-fidget': '3d:idle-mine3d:bgm-crystal-cavern',
  'sim-organize': '3d:sokoban3d:bgm-cabin',
  'sim-cook': '3d:whack3d:bgm-kitchen-swing',
  'sim-fix': '3d:whack3d:bgm-workshop-groove',
  'sim-flower': '3d:room-decor:bgm-sage-garden',
  'sim-dressup': '3d:room-decor:bgm-dusk-lounge',
  'grid-sort': '3d:sokoban3d:bgm-garden',
  'idle-pet': '3d:diorama:bgm-daily',
  'idle-hatch': '3d:diorama:bgm-isle',
  'kids-puzzle': '3d:whack3d:bgm-garden-bounce',
  'cards-dungeon': '3d:rogue3d:bgm-dungeon-march',
};

const entries = CATALOG.entries.filter((e) => e.engine === '2d');
const problems = [];
const slugs = new Set(entries.map((e) => e.slug));
for (const slug of slugs) if (!PICK[slug]) problems.push(`2D 模板缺少 BGM 映射：${slug}`);
for (const slug of Object.keys(PICK)) if (!slugs.has(slug)) problems.push(`BGM 映射含未知 2D 模板：${slug}`);
const assetById = new Map(AF.assets.map((a) => [a.id, a]));
for (const [slug, id] of Object.entries(PICK)) {
  const a = assetById.get(id);
  if (!a) problems.push(`${slug}: BGM 资产不存在 ${id}`);
  else if (a.type !== 'bgm') problems.push(`${slug}: 资产 ${id} 不是 bgm（type=${a.type}）`);
  else if (!['CC-BY-4.0', 'CC0-1.0'].includes(a.license)) problems.push(`${slug}: BGM 许可不对外 ${a.license}`);
}
const usedTracks = new Set(Object.values(PICK));
if (problems.length) {
  console.error('✗ 2D BGM 映射校验失败：');
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}

const out = {
  schemaVersion: '1.0',
  name: 'SpecForge 2D L1 BGM reuse map',
  generatedBy: 'scripts/build-2d-bgm-map.mjs',
  policy: {
    strategy: 'reuse-3d-bgm',
    upstream: '仅复用 3D 素材库已入库的零附加条件 BGM（ACE-Step 1.5 XL Turbo，MIT，55 首 + 程序化原创 CC0 3 首）；文件只保留一份，不复制、不重复生成。',
    outbound: 'CC BY 4.0（AI 生成，署名 SpecForge Contributors）/ CC0-1.0（程序化原创）',
    runtime: 'standard 档位内联为 data:audio/mpeg;base64；随包写署名；首手势解锁、循环淡入、静音偏好持久化、切后台暂停；light / none 不含 BGM',
  },
  counts: { templates: entries.length, uniqueTracks: usedTracks.size, aiTracks: [...usedTracks].filter((id) => assetById.get(id)?.origin === 'ai').length, proceduralTracks: [...usedTracks].filter((id) => assetById.get(id)?.origin === 'procedural').length },
  mappings: entries.map((e) => {
    const a = assetById.get(PICK[e.slug]);
    return { slug: e.slug, title: e.title, category: e.category.id, bgmId: a.id, sourceId: a.sourceId, origin: a.origin, license: a.license, bytes: a.bytes };
  }),
};
const text = `${JSON.stringify(out, null, 2)}\n`;

if (checkMode) {
  if (!fs.existsSync(OUT)) {
    console.error('✗ 2D BGM 映射缺失：先跑 npm run 2d-bgm:build');
    process.exit(1);
  }
  if (fs.readFileSync(OUT, 'utf8') !== text) {
    console.error('✗ library/2d/bgm-map.json 与当前映射 / 素材目录不同步');
    process.exit(1);
  }
  console.log(`✓ 2D BGM 复用映射通过：${entries.length} 个模板 → ${usedTracks.size} 首复用 BGM（AI ${out.counts.aiTracks} + 程序化 ${out.counts.proceduralTracks}），文件不重复`);
  process.exit(0);
}
fs.writeFileSync(OUT, text, 'utf8');
console.log(`✓ 已写 library/2d/bgm-map.json：${entries.length} 个模板 → ${usedTracks.size} 首复用 BGM（AI ${out.counts.aiTracks} + 程序化 ${out.counts.proceduralTracks}）`);
