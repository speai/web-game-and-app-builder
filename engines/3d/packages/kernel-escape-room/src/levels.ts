// 旗舰 11 · 密室开门 12 间手工关卡（3 主题 × 4 章）。
// 每间房都遵循同一条可验证闭环：查 3 处线索 → 拿道具/用道具 → 按顺序扳 3 处机关 → 读 3 位密码开锁 → 开门逃脱。
// 不同章节通过「依赖链、道具组合、机关顺序、密码位分配」变化，全部 12 关由 solver 深度优先/BFS 证明有解。

import type { Condition, Effect, HotspotDef, LevelDef, ThemeId } from './types.js';

const needs = (c?: Condition): { requires?: Condition } => (c ? { requires: c } : {});

// ---------------------------------------------------------------------------
// 书房 · 烛影书斋
// ---------------------------------------------------------------------------
const S = {
  note: (requires?: Condition): HotspotDef => ({
    id: 'note', kind: 'clue', labelKey: 'hotspot.study.note', ...needs(requires),
    grants: { flags: ['saw-note'], clue: 'study-note' },
  }),
  clock: (requires?: Condition): HotspotDef => ({
    id: 'clock', kind: 'clue', labelKey: 'hotspot.study.clock', ...needs(requires),
    grants: { flags: ['saw-clock'], clue: 'study-clock' },
  }),
  painting: (requires?: Condition): HotspotDef => ({
    id: 'painting', kind: 'clue', labelKey: 'hotspot.study.painting', ...needs(requires),
    grants: { flags: ['saw-painting'], clue: 'study-painting' },
  }),
  bookshelf: (requires?: Condition): HotspotDef => ({
    id: 'bookshelf', kind: 'pickup', labelKey: 'hotspot.study.bookshelf', ...needs(requires),
    grants: { item: 'brass-key', flags: ['took-brass-key'] },
  }),
  globe: (requires?: Condition): HotspotDef => ({
    id: 'globe', kind: 'pickup', labelKey: 'hotspot.study.globe', ...needs(requires),
    grants: { item: 'ink-seal', flags: ['took-ink-seal'] },
  }),
  drawer: (requires: Condition, grants: Effect): HotspotDef => ({
    id: 'drawer', kind: 'use', labelKey: 'hotspot.study.drawer', requires, grants,
  }),
  candle: (id: 'candle-a' | 'candle-b' | 'candle-c', requires?: Condition): HotspotDef => ({
    id, kind: 'switch', labelKey: `hotspot.switch.${id}`, ...needs(requires),
  }),
  safe: (requires: Condition): HotspotDef => ({
    id: 'safe', kind: 'dial', labelKey: 'hotspot.study.safe', requires,
    grants: { flags: ['exit-open'], clue: 'study-safe' },
  }),
  door: (requires: Condition): HotspotDef => ({
    id: 'door', kind: 'door', labelKey: 'hotspot.study.door', requires,
  }),
};

const STUDY_DRAWER_GRANTS: Effect = { flags: ['candles-ready'], clue: 'study-drawer' };
const STUDY_SWITCH_REWARD: Effect = { flags: ['switches-done'] };
const STUDY_CANDLES = (req: Condition): HotspotDef[] => [S.candle('candle-a', req), S.candle('candle-b', req), S.candle('candle-c', req)];
const ST_SW = { flags: ['candles-ready'] };
const ST_DIAL_FLAGS = ['saw-note', 'saw-clock', 'saw-painting', 'switches-done'];

// ---------------------------------------------------------------------------
// 实验室 · 量子实验室
// ---------------------------------------------------------------------------
const L = {
  terminal: (requires?: Condition): HotspotDef => ({
    id: 'terminal', kind: 'clue', labelKey: 'hotspot.lab.terminal', ...needs(requires),
    grants: { flags: ['saw-terminal'], clue: 'lab-terminal' },
  }),
  whiteboard: (requires?: Condition): HotspotDef => ({
    id: 'whiteboard', kind: 'clue', labelKey: 'hotspot.lab.whiteboard', ...needs(requires),
    grants: { flags: ['saw-whiteboard'], clue: 'lab-whiteboard' },
  }),
  reactor: (requires?: Condition): HotspotDef => ({
    id: 'reactor', kind: 'clue', labelKey: 'hotspot.lab.reactor', ...needs(requires),
    grants: { flags: ['saw-reactor'], clue: 'lab-reactor' },
  }),
  microscope: (requires?: Condition): HotspotDef => ({
    id: 'microscope', kind: 'pickup', labelKey: 'hotspot.lab.microscope', ...needs(requires),
    grants: { item: 'lab-fuse', flags: ['took-fuse'] },
  }),
  cabinet: (requires?: Condition): HotspotDef => ({
    id: 'cabinet', kind: 'pickup', labelKey: 'hotspot.lab.cabinet', ...needs(requires),
    grants: { item: 'keycard', flags: ['took-keycard'] },
  }),
  fuseBox: (requires?: Condition): HotspotDef => ({
    id: 'fuse-box', kind: 'use', labelKey: 'hotspot.lab.fuseBox',
    requires: { items: ['lab-fuse'], ...(requires ?? {}) },
    grants: { flags: ['power-on'], consume: 'lab-fuse' },
  }),
  breaker: (id: 'breaker-a' | 'breaker-b' | 'breaker-c', requires?: Condition): HotspotDef => ({
    id, kind: 'switch', labelKey: `hotspot.switch.${id}`, ...needs(requires),
  }),
  console: (requires: Condition): HotspotDef => ({
    id: 'console', kind: 'dial', labelKey: 'hotspot.lab.console', requires,
    grants: { flags: ['console-open'], clue: 'lab-console' },
  }),
  door: (requires: Condition): HotspotDef => ({
    id: 'door', kind: 'door', labelKey: 'hotspot.lab.door', requires,
  }),
};

const LAB_SWITCH_REWARD: Effect = { flags: ['breakers-done'] };
const LAB_BREAKERS = (req: Condition): HotspotDef[] => [
  L.breaker('breaker-a', req), L.breaker('breaker-b', req), L.breaker('breaker-c', req),
];
const LB_SW = { flags: ['power-on'] };
const LB_DIAL_FLAGS = ['saw-terminal', 'saw-whiteboard', 'saw-reactor', 'breakers-done'];
const LB_DOOR: Condition = { flags: ['console-open'], items: ['keycard'] };

// ---------------------------------------------------------------------------
// 船舱 · 幽灵船舱
// ---------------------------------------------------------------------------
const C = {
  logbook: (requires?: Condition): HotspotDef => ({
    id: 'logbook', kind: 'clue', labelKey: 'hotspot.cabin.logbook', ...needs(requires),
    grants: { flags: ['saw-logbook'], clue: 'cabin-logbook' },
  }),
  map: (requires?: Condition): HotspotDef => ({
    id: 'map', kind: 'clue', labelKey: 'hotspot.cabin.map', ...needs(requires),
    grants: { flags: ['saw-map'], clue: 'cabin-map' },
  }),
  compass: (requires?: Condition): HotspotDef => ({
    id: 'compass', kind: 'clue', labelKey: 'hotspot.cabin.compass', ...needs(requires),
    grants: { flags: ['saw-compass'], clue: 'cabin-compass' },
  }),
  lantern: (requires?: Condition): HotspotDef => ({
    id: 'lantern', kind: 'pickup', labelKey: 'hotspot.cabin.lantern', ...needs(requires),
    grants: { item: 'crank-key', flags: ['took-crank'] },
  }),
  barrel: (requires?: Condition): HotspotDef => ({
    id: 'barrel', kind: 'pickup', labelKey: 'hotspot.cabin.barrel', ...needs(requires),
    grants: { item: 'signal-battery', flags: ['took-battery'] },
  }),
  crankSlot: (requires?: Condition): HotspotDef => ({
    id: 'crank-slot', kind: 'use', labelKey: 'hotspot.cabin.crankSlot', ...needs(requires),
    requires: { items: ['crank-key'], ...(requires ?? {}) },
    grants: { flags: ['valves-ready'], consume: 'crank-key' },
  }),
  radio: (requires?: Condition): HotspotDef => ({
    id: 'radio', kind: 'use', labelKey: 'hotspot.cabin.radio', ...needs(requires),
    requires: { items: ['signal-battery'], ...(requires ?? {}) },
    grants: { flags: ['signal-on'], consume: 'signal-battery' },
  }),
  valve: (id: 'valve-a' | 'valve-b' | 'valve-c', requires?: Condition): HotspotDef => ({
    id, kind: 'switch', labelKey: `hotspot.switch.${id}`, ...needs(requires),
  }),
  strongbox: (requires: Condition): HotspotDef => ({
    id: 'strongbox', kind: 'dial', labelKey: 'hotspot.cabin.strongbox', requires,
    grants: { flags: ['exit-open'], clue: 'cabin-strongbox' },
  }),
  door: (requires: Condition): HotspotDef => ({
    id: 'door', kind: 'door', labelKey: 'hotspot.cabin.door', requires,
  }),
};

const CABIN_SWITCH_REWARD: Effect = { flags: ['valves-done'] };
const CABIN_VALVES = (req: Condition): HotspotDef[] => [
  C.valve('valve-a', req), C.valve('valve-b', req), C.valve('valve-c', req),
];
const CB_SW = { flags: ['valves-ready'] };
const CB_DIAL_FLAGS = ['saw-logbook', 'saw-map', 'saw-compass', 'valves-done'];
const CB_DOOR: Condition = { flags: ['exit-open', 'signal-on'] };

export const LEVELS: readonly LevelDef[] = [
  // ============================ 书房 ============================
  {
    id: 'study-1', theme: 'study', chapter: 1, code: '472',
    switchOrder: ['candle-b', 'candle-a', 'candle-c'], switchReward: STUDY_SWITCH_REWARD,
    dialId: 'safe', doorId: 'door',
    clueDigits: { note: 0, clock: 1, painting: 2 },
    targetSeconds: [55, 90],
    hotspots: [
      S.note(), S.clock(), S.painting(),
      S.bookshelf(), S.drawer({ items: ['brass-key'] }, { ...STUDY_DRAWER_GRANTS, consume: 'brass-key' }),
      ...STUDY_CANDLES(ST_SW),
      S.safe({ flags: ST_DIAL_FLAGS }),
      S.door({ flags: ['exit-open'] }),
    ],
  },
  {
    id: 'study-2', theme: 'study', chapter: 2, code: '815',
    switchOrder: ['candle-a', 'candle-c', 'candle-b'], switchReward: STUDY_SWITCH_REWARD,
    dialId: 'safe', doorId: 'door',
    clueDigits: { note: 2, painting: 0, clock: 1 },
    targetSeconds: [60, 100],
    hotspots: [
      S.note(),
      S.painting({ flags: ['saw-note'] }),
      S.clock({ flags: ['saw-painting'] }),
      S.globe(), S.drawer({ items: ['ink-seal'] }, { ...STUDY_DRAWER_GRANTS, consume: 'ink-seal' }),
      ...STUDY_CANDLES(ST_SW),
      S.safe({ flags: ST_DIAL_FLAGS }),
      S.door({ flags: ['exit-open'] }),
    ],
  },
  {
    id: 'study-3', theme: 'study', chapter: 3, code: '296',
    switchOrder: ['candle-c', 'candle-b', 'candle-a'], switchReward: STUDY_SWITCH_REWARD,
    dialId: 'safe', doorId: 'door',
    clueDigits: { clock: 0, painting: 1, note: 2 },
    targetSeconds: [65, 110],
    hotspots: [
      S.clock(), S.note({ flags: ['saw-clock'] }), S.painting({ flags: ['saw-clock'] }),
      S.globe(), S.bookshelf({ flags: ['saw-clock'] }),
      S.drawer({ items: ['brass-key'] }, { ...STUDY_DRAWER_GRANTS, consume: 'brass-key' }),
      ...STUDY_CANDLES(ST_SW),
      S.safe({ flags: ST_DIAL_FLAGS, items: ['ink-seal'] }),
      S.door({ flags: ['exit-open'] }),
    ],
  },
  {
    id: 'study-4', theme: 'study', chapter: 4, code: '604',
    switchOrder: ['candle-b', 'candle-c', 'candle-a'], switchReward: STUDY_SWITCH_REWARD,
    dialId: 'safe', doorId: 'door',
    clueDigits: { painting: 0, note: 1, clock: 2 },
    targetSeconds: [75, 125],
    hotspots: [
      S.clock(), S.note(),
      S.painting({ flags: ['saw-clock'] }),
      S.bookshelf({ flags: ['saw-painting'] }), S.globe({ flags: ['saw-note'] }),
      S.drawer({ items: ['brass-key', 'ink-seal'] }, { ...STUDY_DRAWER_GRANTS, consume: 'brass-key' }),
      ...STUDY_CANDLES(ST_SW),
      S.safe({ flags: ST_DIAL_FLAGS, items: ['ink-seal'] }),
      S.door({ flags: ['exit-open'] }),
    ],
  },

  // ============================ 实验室 ============================
  {
    id: 'lab-1', theme: 'lab', chapter: 1, code: '351',
    switchOrder: ['breaker-b', 'breaker-a', 'breaker-c'], switchReward: LAB_SWITCH_REWARD,
    dialId: 'console', doorId: 'door',
    clueDigits: { terminal: 0, whiteboard: 1, reactor: 2 },
    targetSeconds: [55, 90],
    hotspots: [
      L.terminal(), L.whiteboard(), L.reactor(),
      L.microscope(), L.fuseBox(),
      ...LAB_BREAKERS(LB_SW),
      L.cabinet(),
      L.console({ flags: LB_DIAL_FLAGS }),
      L.door(LB_DOOR),
    ],
  },
  {
    id: 'lab-2', theme: 'lab', chapter: 2, code: '728',
    switchOrder: ['breaker-c', 'breaker-b', 'breaker-a'], switchReward: LAB_SWITCH_REWARD,
    dialId: 'console', doorId: 'door',
    clueDigits: { whiteboard: 2, reactor: 0, terminal: 1 },
    targetSeconds: [60, 100],
    hotspots: [
      L.terminal(),
      L.whiteboard({ flags: ['saw-terminal'] }),
      L.reactor({ flags: ['saw-whiteboard'] }),
      L.microscope(), L.fuseBox(),
      ...LAB_BREAKERS(LB_SW),
      L.cabinet({ flags: ['saw-reactor'] }),
      L.console({ flags: LB_DIAL_FLAGS }),
      L.door(LB_DOOR),
    ],
  },
  {
    id: 'lab-3', theme: 'lab', chapter: 3, code: '943',
    switchOrder: ['breaker-a', 'breaker-c', 'breaker-b'], switchReward: LAB_SWITCH_REWARD,
    dialId: 'console', doorId: 'door',
    clueDigits: { reactor: 0, terminal: 1, whiteboard: 2 },
    targetSeconds: [65, 110],
    hotspots: [
      L.reactor(),
      L.terminal({ flags: ['saw-reactor'] }),
      L.whiteboard({ flags: ['saw-terminal'] }),
      L.microscope(), L.fuseBox(),
      ...LAB_BREAKERS(LB_SW),
      L.cabinet({ flags: ['power-on'] }),
      L.console({ flags: LB_DIAL_FLAGS }),
      L.door(LB_DOOR),
    ],
  },
  {
    id: 'lab-4', theme: 'lab', chapter: 4, code: '186',
    switchOrder: ['breaker-b', 'breaker-c', 'breaker-a'], switchReward: LAB_SWITCH_REWARD,
    dialId: 'console', doorId: 'door',
    clueDigits: { whiteboard: 0, reactor: 2, terminal: 1 },
    targetSeconds: [75, 125],
    hotspots: [
      L.terminal(),
      L.whiteboard({ flags: ['saw-terminal'] }),
      L.reactor({ flags: ['saw-whiteboard'] }),
      L.microscope(), L.fuseBox(),
      ...LAB_BREAKERS(LB_SW),
      L.cabinet({ flags: ['breakers-done'] }),
      L.console({ flags: LB_DIAL_FLAGS }),
      L.door(LB_DOOR),
    ],
  },

  // ============================ 船舱 ============================
  {
    id: 'cabin-1', theme: 'cabin', chapter: 1, code: '527',
    switchOrder: ['valve-b', 'valve-a', 'valve-c'], switchReward: CABIN_SWITCH_REWARD,
    dialId: 'strongbox', doorId: 'door',
    clueDigits: { logbook: 0, map: 1, compass: 2 },
    targetSeconds: [65, 105],
    hotspots: [
      C.logbook(), C.map(), C.compass(),
      C.lantern(), C.crankSlot(),
      C.barrel(), C.radio(),
      ...CABIN_VALVES(CB_SW),
      C.strongbox({ flags: CB_DIAL_FLAGS }),
      C.door(CB_DOOR),
    ],
  },
  {
    id: 'cabin-2', theme: 'cabin', chapter: 2, code: '390',
    switchOrder: ['valve-c', 'valve-a', 'valve-b'], switchReward: CABIN_SWITCH_REWARD,
    dialId: 'strongbox', doorId: 'door',
    clueDigits: { map: 2, compass: 0, logbook: 1 },
    targetSeconds: [70, 115],
    hotspots: [
      C.logbook(),
      C.map({ flags: ['saw-logbook'] }),
      C.compass({ flags: ['saw-map'] }),
      C.lantern(), C.crankSlot(),
      C.barrel(), C.radio(),
      ...CABIN_VALVES(CB_SW),
      C.strongbox({ flags: CB_DIAL_FLAGS }),
      C.door(CB_DOOR),
    ],
  },
  {
    id: 'cabin-3', theme: 'cabin', chapter: 3, code: '764',
    switchOrder: ['valve-a', 'valve-c', 'valve-b'], switchReward: CABIN_SWITCH_REWARD,
    dialId: 'strongbox', doorId: 'door',
    clueDigits: { compass: 0, logbook: 1, map: 2 },
    targetSeconds: [75, 120],
    hotspots: [
      C.compass(),
      C.logbook({ flags: ['saw-compass'] }),
      C.barrel({ flags: ['saw-logbook'] }),
      C.radio(),
      C.map({ flags: ['signal-on'] }),
      C.lantern(), C.crankSlot({ flags: ['signal-on'] }),
      ...CABIN_VALVES(CB_SW),
      C.strongbox({ flags: CB_DIAL_FLAGS }),
      C.door(CB_DOOR),
    ],
  },
  {
    id: 'cabin-4', theme: 'cabin', chapter: 4, code: '219',
    switchOrder: ['valve-b', 'valve-c', 'valve-a'], switchReward: CABIN_SWITCH_REWARD,
    dialId: 'strongbox', doorId: 'door',
    clueDigits: { logbook: 2, compass: 1, map: 0 },
    targetSeconds: [80, 130],
    hotspots: [
      C.logbook(), C.map(),
      C.lantern(), C.crankSlot(),
      C.compass({ flags: ['valves-ready'] }),
      C.barrel(), C.radio(),
      ...CABIN_VALVES(CB_SW),
      C.strongbox({ flags: CB_DIAL_FLAGS }),
      C.door(CB_DOOR),
    ],
  },
];

export const LEVEL_IDS: readonly string[] = LEVELS.map((l) => l.id);

const BY_ID = new Map<string, LevelDef>(LEVELS.map((l) => [l.id, l]));

export function getLevel(id: string): LevelDef | undefined {
  return BY_ID.get(id);
}

export function requireLevel(id: string): LevelDef {
  const lvl = BY_ID.get(id);
  if (!lvl) throw new RangeError(`unknown escape-room level: ${id}`);
  return lvl;
}

export function levelsForTheme(theme: ThemeId): readonly LevelDef[] {
  return LEVELS.filter((l) => l.theme === theme);
}