/**
 * kernel-kids-puzzle — 「儿童形状配对」纯状态内核。
 *
 * 三套原创主题各 8 个图形：形状乐园 / 自然花园 / 甜品小屋。
 * 每局 2 块配对板，每板 4 对或 6 对：
 *  先点一个彩色图形（select），再点它对应的灰色剪影槽位（place）。
 * 配对正确图形落入槽位并得分；配错只提示「再试试」，不扣心、不淘汰，可以无限重试。
 * 每板可用 1 次提示（同时点亮一形一槽），用提示的正确放置扣 25% 得分；
 * 本题配错 1 次扣 20%、2 次扣 40%（单次得分保底 40%）。
 * 放完当前板点「下一组」，两块板都完成并点查看成绩后结束。
 */
import { cluePoints, gradeStars, pickRoundQuestions, thinkRng } from '@games/think';
import { shuffle, type Rng } from '@games/drill';

export const KIDS_PUZZLE_TOTAL_BOARDS = 2;
export const KIDS_PUZZLE_MAX_HINTS = 1;

export type KidsPuzzleTheme = 'shapes' | 'garden' | 'sweets';
export type KidsPuzzlePairs = 4 | 6;

export interface PuzzleItem {
  readonly id: string;
  readonly name: string;
  /** 原创 SVG 图形键。 */
  readonly icon: string;
}

export interface PuzzleThemeSpec {
  readonly id: KidsPuzzleTheme;
  readonly name: string;
  readonly subtitle: string;
  readonly blurb: string;
  readonly items: readonly PuzzleItem[];
}

export const KIDS_PUZZLE_THEMES: Readonly<Record<KidsPuzzleTheme, PuzzleThemeSpec>> = {
  shapes: {
    id: 'shapes',
    name: '形状乐园',
    subtitle: '圆形、方形、星星，先认一认识形状',
    blurb: '最基础的几何形状换上了明亮颜色：先点彩色图形，再点它的灰色影子，看看谁和谁是一对。',
    items: [
      { id: 'circle', name: '圆形', icon: 'circle' },
      { id: 'square', name: '正方形', icon: 'square' },
      { id: 'triangle', name: '三角形', icon: 'triangle' },
      { id: 'star', name: '五角星', icon: 'star' },
      { id: 'heart', name: '爱心', icon: 'heart' },
      { id: 'diamond', name: '菱形', icon: 'diamond' },
      { id: 'hexagon', name: '六边形', icon: 'hexagon' },
      { id: 'moon', name: '月牙', icon: 'moon' },
    ],
  },
  garden: {
    id: 'garden',
    name: '自然花园',
    subtitle: '树叶、蘑菇、小太阳，户外朋友排排站',
    blurb: '花园里的小东西变成了彩色卡片：仔细看轮廓的边边角角，把每张卡片送回它的影子里。',
    items: [
      { id: 'leaf', name: '树叶', icon: 'leaf' },
      { id: 'mushroom', name: '蘑菇', icon: 'mushroom' },
      { id: 'flower', name: '花朵', icon: 'flower' },
      { id: 'tree', name: '大树', icon: 'tree' },
      { id: 'cloud', name: '云朵', icon: 'cloud' },
      { id: 'sun', name: '太阳', icon: 'sun' },
      { id: 'raindrop', name: '雨滴', icon: 'raindrop' },
      { id: 'mountain', name: '小山', icon: 'mountain' },
    ],
  },
  sweets: {
    id: 'sweets',
    name: '甜品小屋',
    subtitle: '蛋糕、甜甜圈、棒棒糖，甜甜的形状配对',
    blurb: '欢迎来到甜品小屋！每种点心都有独特的轮廓，看清楚再配对，不着急也能全部放对。',
    items: [
      { id: 'cupcake', name: '纸杯蛋糕', icon: 'cupcake' },
      { id: 'donut', name: '甜甜圈', icon: 'donut' },
      { id: 'icecream', name: '冰淇淋', icon: 'icecream' },
      { id: 'candy', name: '糖果', icon: 'candy' },
      { id: 'cookie', name: '曲奇', icon: 'cookie' },
      { id: 'lollipop', name: '棒棒糖', icon: 'lollipop' },
      { id: 'strawberry', name: '草莓', icon: 'strawberry' },
      { id: 'pear', name: '香梨', icon: 'pear' },
    ],
  },
};

export const KIDS_PUZZLE_THEME_IDS: readonly KidsPuzzleTheme[] = ['shapes', 'garden', 'sweets'];
export const KIDS_PUZZLE_PAIRS_IDS: readonly KidsPuzzlePairs[] = [4, 6];

export interface KidsPuzzleConfig {
  theme: KidsPuzzleTheme;
  pairs: KidsPuzzlePairs;
}

export function normalizeConfigKidsPuzzle(input?: { theme?: string; pairs?: string | number } | null): KidsPuzzleConfig {
  const theme = KIDS_PUZZLE_THEME_IDS.includes(input?.theme as KidsPuzzleTheme)
    ? (input?.theme as KidsPuzzleTheme)
    : 'shapes';
  const pairs = Number(input?.pairs) === 6 ? 6 : 4;
  return { theme, pairs };
}

export interface PuzzleBoard {
  /** 本板的物品 id（作为集合用）。 */
  readonly items: readonly string[];
  /** 每个槽位期望的物品 id（槽位显示顺序）。 */
  readonly slots: readonly string[];
  /** 托盘里彩色图形的显示顺序。 */
  readonly tray: readonly string[];
  /** 已经正确放入槽位的物品 id。 */
  readonly placed: readonly string[];
}

export interface StateKidsPuzzle {
  readonly theme: KidsPuzzleTheme;
  readonly pairs: KidsPuzzlePairs;
  readonly seed: number;
  readonly totalBoards: number;
  readonly boardIndex: number;
  readonly boards: readonly PuzzleBoard[];
  /** 一块板上共有多少对（= pairs）。 */
  readonly perBoard: number;
  /** 整局需要配对的总次数（= pairs × totalBoards）。 */
  readonly total: number;
  readonly selected: string | null;
  readonly hintId: string;
  readonly matched: number;
  readonly wrong: number;
  readonly wrongTries: number;
  readonly attemptWrong: number;
  readonly totalHints: number;
  readonly maxHints: number;
  /** 当前这一块板已经用掉的提示次数（每块板最多 maxHints 次，进入下一块板清零）。 */
  readonly hintsThisBoard: number;
  readonly lastEvent: string;
  readonly lastPoints: number;
  readonly score: number;
  readonly status: 'playing' | 'done';
  readonly endedReason: '' | 'complete';
  readonly elapsedMs: number;
}

function makeBoard(items: readonly string[], rng: Rng): PuzzleBoard {
  const slots = shuffle(items, rng);
  let tray = shuffle(items, rng);
  // 让托盘顺序与槽位顺序至少错开一位，避免直观“对位”降低观察乐趣。
  if (tray.length > 1 && tray.every((id, i) => id === slots[i])) {
    tray = [...tray.slice(1), tray[0]!];
  }
  return { items: [...items], slots, tray, placed: [] };
}

export function buildKidsPuzzleBoards(theme: KidsPuzzleTheme, pairs: KidsPuzzlePairs, seed: number): PuzzleBoard[] {
  const spec = KIDS_PUZZLE_THEMES[theme];
  const ids = spec.items.map((x) => x.id);
  if (pairs === 4) {
    const pool = shuffle(ids, thinkRng('kids-puzzle:pool', seed));
    return [
      makeBoard(pool.slice(0, 4), thinkRng('kids-puzzle:board:0', seed)),
      makeBoard(pool.slice(4, 8), thinkRng('kids-puzzle:board:1', seed)),
    ];
  }
  return [0, 1].map((b) => {
    const chosen = pickRoundQuestions(ids, 6, thinkRng(`kids-puzzle:board:${b}`, seed));
    return makeBoard(chosen, thinkRng(`kids-puzzle:board-layout:${b}`, seed));
  });
}

export function createStateKidsPuzzle(input: Partial<KidsPuzzleConfig> | { theme?: string; pairs?: string | number } | undefined, seed: number): StateKidsPuzzle {
  const cfg = normalizeConfigKidsPuzzle(input);
  const cleanSeed = Math.floor(Number.isFinite(seed) ? seed : 1);
  const boards = buildKidsPuzzleBoards(cfg.theme, cfg.pairs, cleanSeed);
  return {
    theme: cfg.theme,
    pairs: cfg.pairs,
    seed: cleanSeed,
    totalBoards: KIDS_PUZZLE_TOTAL_BOARDS,
    boardIndex: 0,
    boards,
    perBoard: cfg.pairs,
    total: cfg.pairs * KIDS_PUZZLE_TOTAL_BOARDS,
    selected: null,
    hintId: '',
    matched: 0,
    wrong: 0,
    wrongTries: 0,
    attemptWrong: 0,
    totalHints: 0,
    maxHints: KIDS_PUZZLE_MAX_HINTS,
    hintsThisBoard: 0,
    lastEvent: '',
    lastPoints: 0,
    score: 0,
    status: 'playing',
    endedReason: '',
    elapsedMs: 0,
  };
}

export function currentKidsPuzzleBoard(state: StateKidsPuzzle): PuzzleBoard | null {
  return state.boards[state.boardIndex] ?? null;
}

export function isPuzzleBoardComplete(board: PuzzleBoard): boolean {
  return board.slots.length > 0 && board.placed.length >= board.slots.length;
}

export function currentBoardComplete(state: StateKidsPuzzle): boolean {
  const board = currentKidsPuzzleBoard(state);
  return board ? isPuzzleBoardComplete(board) : false;
}

export function currentBoardPlaced(state: StateKidsPuzzle): number {
  const board = currentKidsPuzzleBoard(state);
  return board ? board.placed.length : 0;
}

/** 托盘里还没放好的图形 id，顺序与 tray 一致。 */
export function boardRemainingTray(board: PuzzleBoard): string[] {
  return board.tray.filter((id) => !board.placed.includes(id));
}

export function kidsPuzzleStars(state: StateKidsPuzzle): 0 | 1 | 2 | 3 {
  if (state.total <= 0 || state.matched <= 0) return 0;
  // 按整局配对正确率折算（配错不淘汰，只影响星级）。
  return gradeStars(Math.max(0, state.total - state.wrong), state.total);
}

export type KidsPuzzleAction =
  | { type: 'select'; id: string }
  | { type: 'place'; slotIndex: number }
  | { type: 'hint' }
  | { type: 'next' }
  | { type: 'tick'; ms: number }
  | { type: 'reset'; seed?: number };

function replaceBoard(state: StateKidsPuzzle, boardIndex: number, board: PuzzleBoard): StateKidsPuzzle {
  return { ...state, boards: state.boards.map((b, i) => (i === boardIndex ? board : b)) };
}

export function dispatchKidsPuzzle(state: StateKidsPuzzle, action: KidsPuzzleAction): StateKidsPuzzle {
  switch (action.type) {
    case 'select': {
      if (state.status !== 'playing') return state;
      const board = currentKidsPuzzleBoard(state);
      if (!board || isPuzzleBoardComplete(board)) return state;
      if (!board.tray.includes(action.id) || board.placed.includes(action.id)) return state;
      if (state.selected === action.id) {
        return { ...state, selected: null, lastEvent: 'deselect' };
      }
      return { ...state, selected: action.id, lastEvent: 'select' };
    }
    case 'place': {
      if (state.status !== 'playing' || !state.selected) return state;
      const board = currentKidsPuzzleBoard(state);
      if (!board) return state;
      const slotIndex = Math.floor(action.slotIndex);
      if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= board.slots.length) return state;
      const expected = board.slots[slotIndex]!;
      if (board.placed.includes(expected)) return state;
      if (expected !== state.selected) {
        return {
          ...state,
          selected: null,
          wrong: state.wrong + 1,
          wrongTries: state.wrongTries + 1,
          attemptWrong: state.attemptWrong + 1,
          lastEvent: 'place-wrong',
          lastPoints: 0,
        };
      }
      const points = cluePoints({
        base: 50,
        streak: 1,
        hintsUsed: state.hintId ? 1 : 0,
        wrong: state.attemptWrong,
        step: 0,
        cap: 1,
        hintPenalty: 0.25,
        wrongPenalty: 0.2,
        minFactor: 0.4,
      });
      const nextBoard: PuzzleBoard = { ...board, placed: [...board.placed, expected] };
      const next = replaceBoard(state, state.boardIndex, nextBoard);
      return {
        ...next,
        selected: null,
        hintId: '',
        attemptWrong: 0,
        matched: state.matched + 1,
        score: state.score + points,
        lastPoints: points,
        lastEvent: 'place-correct',
      };
    }
    case 'hint': {
      if (state.status !== 'playing' || state.hintId || state.hintsThisBoard >= state.maxHints) return state;
      const board = currentKidsPuzzleBoard(state);
      if (!board || isPuzzleBoardComplete(board)) return state;
      const target = board.tray.find((id) => !board.placed.includes(id));
      if (!target) return state;
      return {
        ...state,
        hintId: target,
        totalHints: state.totalHints + 1,
        hintsThisBoard: state.hintsThisBoard + 1,
        lastEvent: 'hint',
      };
    }
    case 'next': {
      if (state.status !== 'playing' || !currentBoardComplete(state)) return state;
      if (state.boardIndex + 1 >= state.totalBoards) {
        return { ...state, status: 'done', endedReason: 'complete', lastEvent: 'done', selected: null, hintId: '' };
      }
      return {
        ...state,
        boardIndex: state.boardIndex + 1,
        selected: null,
        hintId: '',
        attemptWrong: 0,
        hintsThisBoard: 0,
        lastEvent: 'next',
      };
    }
    case 'tick': {
      if (state.status !== 'playing') return state;
      const ms = Math.max(0, Number.isFinite(action.ms) ? action.ms : 0);
      return ms > 0 ? { ...state, elapsedMs: state.elapsedMs + ms } : state;
    }
    case 'reset': {
      const seed = Math.floor(Number.isFinite(action.seed) ? (action.seed as number) : state.seed);
      return createStateKidsPuzzle({ theme: state.theme, pairs: state.pairs }, seed);
    }
    default:
      return state;
  }
}

export function kidsPuzzleSignature(cfg: KidsPuzzleConfig, seed: number): string {
  return `kids-puzzle:${cfg.theme}:${cfg.pairs}:${seed}`;
}