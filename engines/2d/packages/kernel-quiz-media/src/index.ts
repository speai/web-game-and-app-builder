/**
 * kernel-quiz-media — 「声画猜谜」纯状态内核。
 *
 * 三套原创主题（晨间森林 / 街角日常 / 星夜幻想）各 8 道线索：
 * 4 道听原创短旋律（sound，配 motif 由 app 合成）+ 4 道看剪影（silhouette）。
 * 四选一，答错扣一颗心并禁用该项；每题可点 1 次提示（不扣心、降低本题得分）。
 *
 * 计分：基础分（悠闲 100 / 挑战 120）× 连击倍率（+0.2/连对，封顶 ×3）
 *      ×（1 − 0.25×提示 − 0.2×本题答错，保底 0.2）。
 */
import { gradeStars, buildChoices, canUseHint, cluePoints, pickRoundQuestions, thinkRng } from '@games/think';

export const QUIZ_MEDIA_TOTAL = 8;
export const QUIZ_MEDIA_MAX_HINTS = 1;

export type QuizMediaPack = 'meadow' | 'town' | 'night';
export type QuizMediaMode = 'relaxed' | 'challenge';
export type QuizMediaClue = 'sound' | 'silhouette';

export interface QuizMediaItem {
  readonly id: string;
  readonly name: string;
  readonly clue: QuizMediaClue;
  /** 剪影图标的键；听音题在揭晓时也用它展示画面。 */
  readonly icon: string;
  /** 听音题的原创旋律键（sound 必有）。 */
  readonly motif?: string;
  readonly hint: string;
  readonly explain: string;
}

export interface QuizMediaPackSpec {
  readonly id: QuizMediaPack;
  readonly name: string;
  readonly subtitle: string;
  readonly blurb: string;
  readonly items: readonly QuizMediaItem[];
}

export const QUIZ_MEDIA_PACKS: Readonly<Record<QuizMediaPack, QuizMediaPackSpec>> = {
  meadow: {
    id: 'meadow',
    name: '晨间森林',
    subtitle: '听鸟鸣、辨虫声，看清林间剪影',
    blurb: '清晨的森林里藏着会唱歌的小家伙和安静的影子，听听看看，把它们一一认出来。',
    items: [
      { id: 'bird', name: '小鸟', clue: 'sound', icon: 'bird', motif: 'birdsong', hint: '短促又清脆的啾啾声，来自枝头会飞的小家伙。', explain: '小鸟用清脆的短音打招呼，像在枝头跳来跳去。' },
      { id: 'mushroom', name: '蘑菇', clue: 'silhouette', icon: 'mushroom', hint: '它有一顶圆圆的伞盖和短短的柄，常长在雨后草地。', explain: '圆圆的伞盖配短短的柄，雨后最常冒出来。' },
      { id: 'frog', name: '青蛙', clue: 'sound', icon: 'frog', motif: 'frog', hint: '呱呱两声，来自池塘边爱跳的小歌手。', explain: '青蛙的叫声低沉又有节奏，像池塘边的小鼓。' },
      { id: 'leaf', name: '树叶', clue: 'silhouette', icon: 'leaf', hint: '它有尖尖的叶脉，秋天会换颜色。', explain: '叶片上一条主脉向两边分开，像一把小扇子。' },
      { id: 'bee', name: '蜜蜂', clue: 'sound', icon: 'bee', motif: 'bee', hint: '嗡嗡嗡，它总在花丛里忙碌。', explain: '蜜蜂扇动翅膀发出嗡嗡声，还会在花间采蜜。' },
      { id: 'pine', name: '松树', clue: 'silhouette', icon: 'pine', hint: '它尖尖的树冠像一座小宝塔，四季常青。', explain: '松树的树冠一层层向上收尖，像一座绿色宝塔。' },
      { id: 'raindrop', name: '雨点', clue: 'sound', icon: 'raindrop', motif: 'rain', hint: '滴答滴答，从云里落下来。', explain: '雨点从云朵里落下，滴答滴答敲着窗台。' },
      { id: 'blossom', name: '花朵', clue: 'silhouette', icon: 'flower', hint: '它有圆圆的花心和一圈花瓣。', explain: '花朵由一圈花瓣围着花心，风一吹就轻轻摇。' },
    ],
  },
  town: {
    id: 'town',
    name: '街角日常',
    subtitle: '车铃门铃响不停，猜猜身边的小物件',
    blurb: '街角的声音和物品剪影都很熟悉，仔细听一听、看一看，它们就在每天路过的生活里。',
    items: [
      { id: 'bicycle', name: '自行车', clue: 'sound', icon: 'bicycle', motif: 'bikebell', hint: '叮铃两声，两个轮子转呀转。', explain: '自行车铃叮铃一响，提醒前面的人让一让。' },
      { id: 'lantern', name: '灯笼', clue: 'silhouette', icon: 'lantern', hint: '红红的圆肚子，下面挂着穗子，过节时最亮。', explain: '灯笼圆圆的肚子里亮着灯，节日的街上最热闹。' },
      { id: 'train', name: '蒸汽火车', clue: 'sound', icon: 'train', motif: 'train', hint: '呜——汽笛长长，轮子沿着铁轨跑。', explain: '蒸汽火车拉响汽笛，轮子沿着铁轨有节奏地前进。' },
      { id: 'umbrella', name: '雨伞', clue: 'silhouette', icon: 'umbrella', hint: '下雨时打开，像一朵会走的小蘑菇。', explain: '雨伞撑开一片圆顶，把落下的雨滴挡在外面。' },
      { id: 'alarmclock', name: '闹钟', clue: 'sound', icon: 'alarmclock', motif: 'alarmclock', hint: '叮铃铃，每天早上叫你起床。', explain: '闹钟到点就叮铃铃响，提醒新的一天开始啦。' },
      { id: 'teapot', name: '茶壶', clue: 'silhouette', icon: 'teapot', hint: '它有圆肚子、长壶嘴和弯弯的把手。', explain: '茶壶用圆肚子装茶，从长壶嘴倒出香香的茶。' },
      { id: 'doorbell', name: '门铃', clue: 'sound', icon: 'doorbell', motif: 'doorbell', hint: '叮咚——客人到门口啦。', explain: '门铃叮咚两声，是在告诉屋里的人：有客人来啦。' },
      { id: 'sailboat', name: '帆船', clue: 'silhouette', icon: 'sailboat', hint: '它有一片大三角帆，风一吹就向前走。', explain: '帆船扬起三角帆，借风的力量在水面滑行。' },
    ],
  },
  night: {
    id: 'night',
    name: '星夜幻想',
    subtitle: '风铃与鲸歌，穿过夜空里的小小剪影',
    blurb: '夜里也有自己的声音：风铃轻响、鲸鱼低唱、八音盒慢慢转。抬头看看，星星和幻想都在发光。',
    items: [
      { id: 'starchime', name: '星星风铃', clue: 'sound', icon: 'starchime', motif: 'starchime', hint: '几颗小星星碰在一起，叮叮当当往上飘。', explain: '风铃一串串轻响，像夜空里会发光的音符。' },
      { id: 'rocket', name: '火箭', clue: 'silhouette', icon: 'rocket', hint: '尖尖的头、圆圆的身子，尾巴喷火飞上天。', explain: '火箭头尖身长，点着火尾巴冲向高高的天空。' },
      { id: 'whale', name: '鲸鱼', clue: 'sound', icon: 'whale', motif: 'whale', hint: '低低长长的歌声，从很深的大海里传来。', explain: '鲸鱼的歌声低沉悠长，能传到很远很远的海里。' },
      { id: 'moon', name: '月亮', clue: 'silhouette', icon: 'moon', hint: '弯弯的像小船，夜里挂在天空。', explain: '月亮有时弯弯像小船，有时圆圆像银盘。' },
      { id: 'musicbox', name: '八音盒', clue: 'sound', icon: 'musicbox', motif: 'musicbox', hint: '拧紧发条，就流淌出一小段温柔的旋律。', explain: '八音盒拧紧发条，就会叮叮咚咚唱起歌。' },
      { id: 'castle', name: '城堡', clue: 'silhouette', icon: 'castle', hint: '有高高的尖塔和锯齿形的城墙。', explain: '城堡有尖尖的塔顶和城墙垛口，像童话里的剪影。' },
      { id: 'comet', name: '流星', clue: 'sound', icon: 'comet', motif: 'comet', hint: '嗖——一道亮光划过夜空，越跑越快。', explain: '流星拖着长长的亮尾巴，从夜空里飞快划过。' },
      { id: 'planet', name: '行星', clue: 'silhouette', icon: 'planet', hint: '圆圆的星球，外面围着一圈亮亮的光环。', explain: '行星围着恒星转，有的还带着一圈漂亮的光环。' },
    ],
  },
};

export const QUIZ_MEDIA_PACK_IDS: readonly QuizMediaPack[] = ['meadow', 'town', 'night'];
export const QUIZ_MEDIA_MODE_IDS: readonly QuizMediaMode[] = ['relaxed', 'challenge'];

export const QUIZ_MEDIA_MODE_LABEL: Readonly<Record<QuizMediaMode, string>> = {
  relaxed: '悠闲探索',
  challenge: '挑战模式',
};

export interface QuizMediaConfig {
  pack: QuizMediaPack;
  mode: QuizMediaMode;
}

export function normalizeConfigQuizMedia(input?: { pack?: string; mode?: string } | null): QuizMediaConfig {
  const pack = QUIZ_MEDIA_PACK_IDS.includes(input?.pack as QuizMediaPack) ? (input?.pack as QuizMediaPack) : 'meadow';
  const mode = QUIZ_MEDIA_MODE_IDS.includes(input?.mode as QuizMediaMode) ? (input?.mode as QuizMediaMode) : 'relaxed';
  return { pack, mode };
}

export interface QuizMediaQuestion {
  readonly item: QuizMediaItem;
  readonly options: readonly string[];
  readonly answer: number;
}

export interface StateQuizMedia {
  readonly pack: QuizMediaPack;
  readonly mode: QuizMediaMode;
  readonly seed: number;
  readonly total: number;
  readonly index: number;
  readonly questions: readonly QuizMediaQuestion[];
  readonly status: 'playing' | 'done';
  readonly endedReason: '' | 'complete' | 'out-of-lives';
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
  readonly lives: number;
  readonly maxLives: number;
  readonly hintsUsed: number;
  readonly maxHints: number;
  readonly totalHints: number;
  readonly revealed: boolean;
  readonly elapsedMs: number;
}

export function buildQuizMediaRound(pack: QuizMediaPack, seed: number): QuizMediaQuestion[] {
  const spec = QUIZ_MEDIA_PACKS[pack];
  const names = spec.items.map((item) => item.name);
  const ordered = pickRoundQuestions(spec.items, QUIZ_MEDIA_TOTAL, thinkRng('quiz-media:order', seed));
  return ordered.map((item) => {
    const picked = buildChoices(item.name, names, 4, thinkRng(`quiz-media:choices:${item.id}`, seed));
    return { item, options: picked.options, answer: picked.answer };
  });
}

export function createStateQuizMedia(input: Partial<QuizMediaConfig> | undefined, seed: number, withQuestions = true): StateQuizMedia {
  const cfg = normalizeConfigQuizMedia(input);
  const maxLives = cfg.mode === 'challenge' ? 2 : 3;
  const base: StateQuizMedia = {
    pack: cfg.pack,
    mode: cfg.mode,
    seed: Math.floor(Number.isFinite(seed) ? seed : 1),
    total: QUIZ_MEDIA_TOTAL,
    index: 0,
    questions: withQuestions ? buildQuizMediaRound(cfg.pack, Math.floor(Number.isFinite(seed) ? seed : 1)) : [],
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
    lives: maxLives,
    maxLives,
    hintsUsed: 0,
    maxHints: QUIZ_MEDIA_MAX_HINTS,
    totalHints: 0,
    revealed: false,
    elapsedMs: 0,
  };
  return base;
}

export function currentQuizMediaQuestion(state: StateQuizMedia): QuizMediaQuestion | null {
  return state.questions[state.index] ?? null;
}

export function quizMediaBaseScore(mode: QuizMediaMode): number {
  return mode === 'challenge' ? 120 : 100;
}

export function quizMediaStars(state: StateQuizMedia): 0 | 1 | 2 | 3 {
  return gradeStars(state.correct, state.total);
}

export type QuizMediaAction =
  | { type: 'pick'; option: number }
  | { type: 'hint' }
  | { type: 'next' }
  | { type: 'tick'; ms: number }
  | { type: 'reset'; seed?: number };

function resetQuestionFields(state: StateQuizMedia, index: number): StateQuizMedia {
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

export function dispatchQuizMedia(state: StateQuizMedia, action: QuizMediaAction): StateQuizMedia {
  switch (action.type) {
    case 'pick': {
      if (state.status !== 'playing' || state.answered) return state;
      const q = currentQuizMediaQuestion(state);
      if (!q) return state;
      const option = Math.floor(action.option);
      if (!Number.isInteger(option) || option < 0 || option >= q.options.length) return state;
      if (state.tried.includes(option)) return state;
      if (option === q.answer) {
        const nextStreak = state.streak + 1;
        const points = cluePoints({
          base: quizMediaBaseScore(state.mode),
          streak: nextStreak,
          hintsUsed: state.hintsUsed,
          wrong: state.tried.length,
          step: 0.2,
          cap: 3,
          hintPenalty: 0.25,
          wrongPenalty: 0.2,
          minFactor: 0.2,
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
        };
      }
      const lives = state.lives - 1;
      const tried = [...state.tried, option];
      const out = lives <= 0;
      return {
        ...state,
        picked: option,
        tried,
        lastCorrect: false,
        lastPoints: 0,
        lastEvent: out ? 'out-of-lives' : 'pick-wrong',
        lastAnswer: q.answer,
        wrong: state.wrong + 1,
        streak: 0,
        lives: Math.max(0, lives),
        status: out ? 'done' : 'playing',
        endedReason: out ? 'out-of-lives' : '',
      };
    }
    case 'hint': {
      if (state.status !== 'playing' || state.answered || state.revealed) return state;
      if (!currentQuizMediaQuestion(state) || !canUseHint(state.hintsUsed, state.maxHints)) return state;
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
      return createStateQuizMedia({ pack: state.pack, mode: state.mode }, seed);
    }
    default:
      return state;
  }
}

export function quizMediaSignature(cfg: QuizMediaConfig, seed: number): string {
  return `quiz-media:${cfg.pack}:${cfg.mode}:${seed}`;
}