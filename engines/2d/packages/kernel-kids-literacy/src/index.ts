/**
 * kernel-kids-literacy — 「儿童识字」纯状态内核。
 *
 * 三套原创启蒙字包各 8 个常用字：自然启蒙 / 生活伙伴 / 可爱动物。
 * 每局 8 题，看原创插图（+ 拼音）从 3 个汉字里选对；不扣心、不淘汰，答错可以再选。
 *  - 拼音启蒙 guided：题面一直显示拼音，不扣提示分；
 *  - 独立认字 solo：题面隐藏拼音，可点一次「看拼音」提示（扣 25% 得分）。
 * 首次尝试就答对记入 firstTryCorrect，用于结算 1–3 星（≥7 个三星、≥5 个两星、其余一星）。
 */
import { buildChoices, cluePoints, pickRoundQuestions, thinkRng } from '@games/think';

export const KIDS_LITERACY_TOTAL = 8;
export const KIDS_LITERACY_MAX_HINTS = 1;

export type KidsLiteracyPack = 'nature' | 'daily' | 'animals';
export type KidsLiteracyMode = 'guided' | 'solo';

export interface LiteracyItem {
  readonly id: string;
  /** 单个常用汉字。 */
  readonly char: string;
  /** 带声调符号的拼音。 */
  readonly pinyin: string;
  /** 含该字的双字词，如「日出」。 */
  readonly word: string;
  /** 给孩子的一句话解释。 */
  readonly meaning: string;
  /** 原创插图键。 */
  readonly icon: string;
}

export interface LiteracyPackSpec {
  readonly id: KidsLiteracyPack;
  readonly name: string;
  readonly subtitle: string;
  readonly blurb: string;
  readonly items: readonly LiteracyItem[];
}

export const KIDS_LITERACY_PACKS: Readonly<Record<KidsLiteracyPack, LiteracyPackSpec>> = {
  nature: {
    id: 'nature',
    name: '自然启蒙',
    subtitle: '日月山水，认识身边的大自然',
    blurb: '从太阳、月亮到山水火木，八个最亲近自然的汉字，配上图画和拼音一起认。',
    items: [
      { id: 'ri', char: '日', pinyin: 'rì', word: '日出', meaning: '太阳，红红的，照得大地暖洋洋。', icon: 'sun' },
      { id: 'yue', char: '月', pinyin: 'yuè', word: '月亮', meaning: '月亮，夜里挂在天上，有时弯弯有时圆圆。', icon: 'moon' },
      { id: 'shan', char: '山', pinyin: 'shān', word: '高山', meaning: '高高的大山，一座连着一座。', icon: 'mountain' },
      { id: 'shui', char: '水', pinyin: 'shuǐ', word: '喝水', meaning: '清清的水，可以喝，也能浇花。', icon: 'water' },
      { id: 'huo', char: '火', pinyin: 'huǒ', word: '火苗', meaning: '火苗红红的，能取暖、能做饭，但要小心别靠近。', icon: 'fire' },
      { id: 'mu', char: '木', pinyin: 'mù', word: '木头', meaning: '木头，大树的身体，可以做桌子和小椅子。', icon: 'tree' },
      { id: 'shi', char: '石', pinyin: 'shí', word: '石头', meaning: '石头，硬硬的，路边和山上都能见到。', icon: 'stone' },
      { id: 'tian', char: '田', pinyin: 'tián', word: '田地', meaning: '田地，农民伯伯在里面种庄稼。', icon: 'field' },
    ],
  },
  daily: {
    id: 'daily',
    name: '生活伙伴',
    subtitle: '门车书笔，家里家外都认识',
    blurb: '每天都会用到、看到的小物件，学会它们的名字，走到哪里都能认出来。',
    items: [
      { id: 'men', char: '门', pinyin: 'mén', word: '大门', meaning: '门，进进出出都要经过它。', icon: 'door' },
      { id: 'che', char: '车', pinyin: 'chē', word: '汽车', meaning: '车，有轮子，能载着我们去远方。', icon: 'car' },
      { id: 'san', char: '伞', pinyin: 'sǎn', word: '雨伞', meaning: '雨伞，下雨时撑开，挡住小雨滴。', icon: 'umbrella' },
      { id: 'shu', char: '书', pinyin: 'shū', word: '书本', meaning: '书本，一页一页藏着好多故事。', icon: 'book' },
      { id: 'bi', char: '笔', pinyin: 'bǐ', word: '铅笔', meaning: '铅笔，握在手里可以写字、画画。', icon: 'pencil' },
      { id: 'yi', char: '衣', pinyin: 'yī', word: '衣服', meaning: '衣服，穿在身上，暖暖的、漂漂亮亮的。', icon: 'shirt' },
      { id: 'deng', char: '灯', pinyin: 'dēng', word: '台灯', meaning: '台灯，一按开关就亮起来，照亮书本。', icon: 'lamp' },
      { id: 'bei', char: '杯', pinyin: 'bēi', word: '水杯', meaning: '水杯，用来喝水，捧在手里暖暖的。', icon: 'cup' },
    ],
  },
  animals: {
    id: 'animals',
    name: '可爱动物',
    subtitle: '猫狗鸟鱼，和动物朋友打招呼',
    blurb: '猫、狗、鸟、鱼……八位动物朋友排着队来啦，看看图画，找出它们的名字。',
    items: [
      { id: 'mao', char: '猫', pinyin: 'māo', word: '小猫', meaning: '小猫，喵喵叫，爱晒太阳也爱撒娇。', icon: 'cat' },
      { id: 'gou', char: '狗', pinyin: 'gǒu', word: '小狗', meaning: '小狗，汪汪叫，是人类忠诚的好朋友。', icon: 'dog' },
      { id: 'niao', char: '鸟', pinyin: 'niǎo', word: '小鸟', meaning: '小鸟，叽叽喳喳，展开翅膀飞上蓝天。', icon: 'bird' },
      { id: 'yu', char: '鱼', pinyin: 'yú', word: '小鱼', meaning: '小鱼，在水里游来游去，尾巴摆呀摆。', icon: 'fish' },
      { id: 'ma', char: '马', pinyin: 'mǎ', word: '小马', meaning: '小马，哒哒哒跑得飞快，可以在草原上奔跑。', icon: 'horse' },
      { id: 'niu', char: '牛', pinyin: 'niú', word: '小牛', meaning: '小牛，哞哞叫，力气很大，爱吃青草。', icon: 'cow' },
      { id: 'yang', char: '羊', pinyin: 'yáng', word: '小羊', meaning: '小羊，绵绵的毛像白云，咩咩叫着找妈妈。', icon: 'sheep' },
      { id: 'tu', char: '兔', pinyin: 'tù', word: '小兔', meaning: '小兔，长长的耳朵，蹦蹦跳跳爱吃萝卜。', icon: 'rabbit' },
    ],
  },
};

export const KIDS_LITERACY_PACK_IDS: readonly KidsLiteracyPack[] = ['nature', 'daily', 'animals'];
export const KIDS_LITERACY_MODE_IDS: readonly KidsLiteracyMode[] = ['guided', 'solo'];

export const KIDS_LITERACY_MODE_LABEL: Readonly<Record<KidsLiteracyMode, string>> = {
  guided: '拼音启蒙',
  solo: '独立认字',
};

export interface KidsLiteracyConfig {
  pack: KidsLiteracyPack;
  mode: KidsLiteracyMode;
}

export function normalizeConfigKidsLiteracy(input?: { pack?: string; mode?: string } | null): KidsLiteracyConfig {
  const pack = KIDS_LITERACY_PACK_IDS.includes(input?.pack as KidsLiteracyPack)
    ? (input?.pack as KidsLiteracyPack)
    : 'nature';
  const mode = KIDS_LITERACY_MODE_IDS.includes(input?.mode as KidsLiteracyMode)
    ? (input?.mode as KidsLiteracyMode)
    : 'guided';
  return { pack, mode };
}

export interface KidsLiteracyQuestion {
  readonly item: LiteracyItem;
  readonly options: readonly string[];
  readonly answer: number;
}

export interface StateKidsLiteracy {
  readonly pack: KidsLiteracyPack;
  readonly mode: KidsLiteracyMode;
  readonly seed: number;
  readonly total: number;
  readonly index: number;
  readonly questions: readonly KidsLiteracyQuestion[];
  readonly status: 'playing' | 'done';
  readonly endedReason: '' | 'complete';
  readonly answered: boolean;
  readonly picked: number;
  readonly tried: readonly number[];
  readonly lastCorrect: boolean;
  readonly lastPoints: number;
  readonly lastEvent: string;
  readonly lastAnswer: number;
  readonly score: number;
  readonly streak: number;
  readonly bestStreak: number;
  readonly correct: number;
  readonly wrong: number;
  readonly firstTryCorrect: number;
  readonly hintsUsed: number;
  readonly maxHints: number;
  readonly totalHints: number;
  readonly revealed: boolean;
  readonly elapsedMs: number;
}

export function buildKidsLiteracyRound(pack: KidsLiteracyPack, seed: number): KidsLiteracyQuestion[] {
  const spec = KIDS_LITERACY_PACKS[pack];
  const chars = spec.items.map((x) => x.char);
  const ordered = pickRoundQuestions(spec.items, KIDS_LITERACY_TOTAL, thinkRng('kids-literacy:order', seed));
  return ordered.map((item) => {
    const picked = buildChoices(item.char, chars, 3, thinkRng(`kids-literacy:choices:${item.id}`, seed));
    return { item, options: picked.options, answer: picked.answer };
  });
}

export function createStateKidsLiteracy(input: Partial<KidsLiteracyConfig> | undefined, seed: number): StateKidsLiteracy {
  const cfg = normalizeConfigKidsLiteracy(input);
  const cleanSeed = Math.floor(Number.isFinite(seed) ? seed : 1);
  return {
    pack: cfg.pack,
    mode: cfg.mode,
    seed: cleanSeed,
    total: KIDS_LITERACY_TOTAL,
    index: 0,
    questions: buildKidsLiteracyRound(cfg.pack, cleanSeed),
    status: 'playing',
    endedReason: '',
    answered: false,
    picked: -1,
    tried: [],
    lastCorrect: false,
    lastPoints: 0,
    lastEvent: '',
    lastAnswer: -1,
    score: 0,
    streak: 0,
    bestStreak: 0,
    correct: 0,
    wrong: 0,
    firstTryCorrect: 0,
    hintsUsed: 0,
    maxHints: KIDS_LITERACY_MAX_HINTS,
    totalHints: 0,
    revealed: false,
    elapsedMs: 0,
  };
}

export function currentKidsLiteracyQuestion(state: StateKidsLiteracy): KidsLiteracyQuestion | null {
  return state.questions[state.index] ?? null;
}

/** 拼音是否在题面可见（启蒙模式恒可见；独立模式答对或点提示后可见）。 */
export function literacyPinyinVisible(state: StateKidsLiteracy): boolean {
  return state.mode === 'guided' || state.answered || state.revealed;
}

/**
 * 儿童友好的星级：按「首次尝试即答对」的数量给星。
 * 8 题：≥7 个三星，≥5 个两星，其余（至少完成）一星；未开始或未答题为 0。
 */
export function literacyStars(state: StateKidsLiteracy): 0 | 1 | 2 | 3 {
  if (state.total <= 0) return 0;
  if (state.correct === 0 && state.answered === false) return 0;
  if (state.firstTryCorrect >= Math.ceil(state.total * 0.85)) return 3;
  if (state.firstTryCorrect >= Math.ceil(state.total * 0.6)) return 2;
  return 1;
}

export type KidsLiteracyAction =
  | { type: 'pick'; option: number }
  | { type: 'hint' }
  | { type: 'next' }
  | { type: 'tick'; ms: number }
  | { type: 'reset'; seed?: number };

function resetQuestionFields(state: StateKidsLiteracy, index: number): StateKidsLiteracy {
  return {
    ...state,
    index,
    answered: false,
    picked: -1,
    tried: [],
    lastCorrect: false,
    lastPoints: 0,
    lastAnswer: -1,
    hintsUsed: 0,
    revealed: false,
  };
}

export function dispatchKidsLiteracy(state: StateKidsLiteracy, action: KidsLiteracyAction): StateKidsLiteracy {
  switch (action.type) {
    case 'pick': {
      if (state.status !== 'playing' || state.answered) return state;
      const q = currentKidsLiteracyQuestion(state);
      if (!q) return state;
      const option = Math.floor(action.option);
      if (!Number.isInteger(option) || option < 0 || option >= q.options.length) return state;
      if (state.tried.includes(option)) return state;
      if (option === q.answer) {
        const nextStreak = state.streak + 1;
        const cleanFirstTry = state.tried.length === 0 && state.hintsUsed === 0;
        const points = cluePoints({
          base: 10,
          streak: nextStreak,
          hintsUsed: state.hintsUsed,
          wrong: state.tried.length,
          step: 0.1,
          cap: 2,
          hintPenalty: 0.25,
          wrongPenalty: 0.2,
          minFactor: 0.4,
        });
        return {
          ...state,
          answered: true,
          picked: option,
          lastCorrect: true,
          lastPoints: points,
          lastEvent: 'pick-correct',
          lastAnswer: q.answer,
          score: state.score + points,
          streak: nextStreak,
          bestStreak: Math.max(state.bestStreak, nextStreak),
          correct: state.correct + 1,
          firstTryCorrect: state.firstTryCorrect + (cleanFirstTry ? 1 : 0),
        };
      }
      return {
        ...state,
        picked: option,
        tried: [...state.tried, option],
        lastCorrect: false,
        lastPoints: 0,
        lastEvent: 'pick-wrong',
        lastAnswer: -1,
        wrong: state.wrong + 1,
        streak: 0,
      };
    }
    case 'hint': {
      if (state.status !== 'playing' || state.answered || state.revealed) return state;
      if (state.mode !== 'solo') return state;
      if (!currentKidsLiteracyQuestion(state)) return state;
      return {
        ...state,
        hintsUsed: state.hintsUsed + 1,
        totalHints: state.totalHints + 1,
        revealed: true,
        lastEvent: 'hint',
      };
    }
    case 'next': {
      if (state.status !== 'playing' || !state.answered) return state;
      if (state.index + 1 >= state.total) {
        return { ...state, status: 'done', endedReason: 'complete', lastEvent: 'done' };
      }
      return { ...resetQuestionFields(state, state.index + 1), lastEvent: 'next' };
    }
    case 'tick': {
      if (state.status !== 'playing') return state;
      const ms = Math.max(0, Number.isFinite(action.ms) ? action.ms : 0);
      return ms > 0 ? { ...state, elapsedMs: state.elapsedMs + ms } : state;
    }
    case 'reset': {
      const seed = Math.floor(Number.isFinite(action.seed) ? (action.seed as number) : state.seed);
      return createStateKidsLiteracy({ pack: state.pack, mode: state.mode }, seed);
    }
    default:
      return state;
  }
}

export function kidsLiteracySignature(cfg: KidsLiteracyConfig, seed: number): string {
  return `kids-literacy:${cfg.pack}:${cfg.mode}:${seed}`;
}