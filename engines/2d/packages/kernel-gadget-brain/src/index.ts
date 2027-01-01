/**
 * kernel-gadget-brain — 「脑洞解谜」纯状态内核。
 *
 * 三套原创脑洞题库各 8 题：生活脑洞 / 自然怪谈 / 文字戏法。
 * 每题四选一、可点 1 次提示；答错扣一颗心并禁用该选项，但可以继续在剩余选项里再想。
 * 三颗心用完（挑战模式两颗）提前结束；全部答完结算。
 *
 * 计分：基础分（悠闲 100 / 挑战 120）× 连击倍率（+0.2/连对，封顶 ×3）
 *      ×（1 − 0.25×提示 − 0.2×本题已答错，保底 0.2）。
 */
import { buildChoices, canUseHint, cluePoints, gradeStars, pickRoundQuestions, shuffleChoices, thinkRng } from '@games/think';

export const GADGET_BRAIN_TOTAL = 8;
export const GADGET_BRAIN_MAX_HINTS = 1;

export type GadgetBrainPack = 'daily' | 'nature' | 'words';
export type GadgetBrainMode = 'relaxed' | 'challenge';

export interface GadgetBrainRiddle {
  readonly id: string;
  readonly tag: string;
  readonly prompt: string;
  readonly options: readonly [string, string, string, string];
  /** 正确选项在原始 options 里的下标。 */
  readonly answer: number;
  readonly hint: string;
  readonly explain: string;
}

export interface GadgetBrainPackSpec {
  readonly id: GadgetBrainPack;
  readonly name: string;
  readonly subtitle: string;
  readonly blurb: string;
  readonly riddles: readonly GadgetBrainRiddle[];
}

export const GADGET_BRAIN_PACKS: Readonly<Record<GadgetBrainPack, GadgetBrainPackSpec>> = {
  daily: {
    id: 'daily',
    name: '生活脑洞',
    subtitle: '把熟悉的小事倒过来想一遍',
    blurb: '生活里最不起眼的细节，换个角度就会“叮”地一下想通。别急着按常识答题。',
    riddles: [
      {
        id: 'alarm',
        tag: '观察',
        prompt: '早晨闹钟响了三遍，小明按掉后却比平时早到学校，为什么？',
        options: ['他把闹钟调快了十分钟', '他前一天晚上住进了学校', '闹钟坏了根本没响', '他向老师请了假'],
        answer: 0,
        hint: '闹钟不是让他多睡，而是“骗”了他。',
        explain: '闹钟被调快了十分钟，他以为要迟到了，赶紧出门，结果比平时更早。',
      },
      {
        id: 'fridge-note',
        tag: '文字',
        prompt: '妈妈把“一把雨伞”放进冰箱，第二天拿出来却一点不冷，为什么？',
        options: ['她放进去的是写着“雨伞”的便签', '冰箱那天恰好没通电', '雨伞穿了厚毛衣', '她把另一把伞拿出来了'],
        answer: 0,
        hint: '放进冰箱的不一定是真的伞。',
        explain: '便签不是伞，当然不会冷；题目只说“一把雨伞”四个字，可没说是真伞。',
      },
      {
        id: 'umbrella-room',
        tag: '生活',
        prompt: '小红在房间里撑开雨伞，妈妈不但没批评，还夸她做得对，为什么？',
        options: ['屋顶漏水，伞正好接住水滴', '她想在屋里拍照', '房间太热需要遮阳', '妈妈没有看见她'],
        answer: 0,
        hint: '屋子那天也在“下雨”。',
        explain: '屋顶漏雨，撑开的伞成了临时小雨棚，帮小红挡住了水滴。',
      },
      {
        id: 'bus-driver',
        tag: '逻辑',
        prompt: '公交车到站，所有乘客都下车了，司机却把车开走了，车上其实还有一个人，是谁？',
        options: ['司机自己', '躲在座位下的猫', '没来得及下车的老人', '一只会说话的鹦鹉'],
        answer: 0,
        hint: '“所有人”里，你漏想了谁？',
        explain: '乘客都下车了，但司机还要把车开走——车上剩下的那个人就是司机。',
      },
      {
        id: 'zero-sugar',
        tag: '生活',
        prompt: '小美买了一瓶标着“0 糖”的气泡水，喝起来却甜甜的，为什么？',
        options: ['甜味来自代糖，不是蔗糖', '水放久了会自己变甜', '杯子里残留了糖', '标签一定写错了'],
        answer: 0,
        hint: '甜不一定来自“糖”。',
        explain: '“0 糖”通常指不加蔗糖，甜味可以由代糖提供；看配料表就明白啦。',
      },
      {
        id: 'cool-bench',
        tag: '推理',
        prompt: '公园长椅被太阳晒得发烫，小明坐下去却觉得凉凉的，最可能为什么？',
        options: ['椅面刚洒过水，水分蒸发带走热量', '他穿了三层棉袄', '那天其实在下大雪', '长椅是冰块做的'],
        answer: 0,
        hint: '水从液体变成水蒸气时，会带走热量。',
        explain: '刚洒过水的椅面在蒸发时吸热，所以短时间内摸起来、坐上去都更凉。',
      },
      {
        id: 'upside-cup',
        tag: '观察',
        prompt: '小刚把一只空玻璃杯倒扣着按进一盆水，杯子里却没有进水，为什么？',
        options: ['杯里有空气，挡住了水', '杯子偷偷加了盖子', '整盆水被冻住了', '杯底破了一个洞'],
        answer: 0,
        hint: '空气也占地方。',
        explain: '倒扣的杯子里原本装着空气，空气占住空间并挡住水，水就进不去多少。',
      },
      {
        id: 'free-sign',
        tag: '文字',
        prompt: '商店门口写着“今日免费”，小林进去拿了一瓶水，出门时却付了钱，为什么？',
        options: ['免费的是进店参观，商品仍要付钱', '店员认错了人', '水是从国外进口的', '他坚持要给小费'],
        answer: 0,
        hint: '想想“免费”修饰的到底是什么。',
        explain: '“免费”说的是进店逛，不含商品；拿水付款一点也没矛盾。',
      },
    ],
  },
  nature: {
    id: 'nature',
    name: '自然怪谈',
    subtitle: '鸟、树、雨和风里藏着的反常识',
    blurb: '大自然常把答案藏在另一个角度里。别被“常识”带跑，仔细想想它真正怎么运转。',
    riddles: [
      {
        id: 'bird-wire',
        tag: '物理',
        prompt: '一只小鸟站在高压线上，脚却没事，为什么？',
        options: ['它只接触同一根线，身体没有形成电流通路', '鸟的脚是木头做的', '高压线那天没有通电', '鸟穿了橡胶鞋'],
        answer: 0,
        hint: '电流需要“进路”和“出路”。',
        explain: '鸟的两只脚都抓在同一根线上，没有电位差，也没有形成回路，电流不会穿过它的身体。',
      },
      {
        id: 'icicle',
        tag: '观察',
        prompt: '冬天屋檐下的冰凌总是尖尖朝下，为什么？',
        options: ['融水沿冰凌往下流，边滴边冻，越冻越尖', '被大风吹成了尖的', '小鸟一口一口啄的', '有人拿刀削过'],
        answer: 0,
        hint: '冰凌是一层一层往下“长”的。',
        explain: '雪水融化后顺着冰凌的尖端往下流，遇冷再结冰，水珠反复包裹，最后越来越尖。',
      },
      {
        id: 'bee-dance',
        tag: '动物',
        prompt: '蜜蜂回到蜂巢后跳起“8 字舞”，它其实是在做什么？',
        options: ['用舞步告诉同伴花蜜的方向和距离', '跳舞锻炼身体', '想把蝴蝶赶走', '假装自己很忙'],
        answer: 0,
        hint: '舞步的方向和时长里藏着信息。',
        explain: '蜜蜂用舞蹈的方向、持续时间和摆尾频率告诉同伴蜜源在哪个方向、有多远。',
      },
      {
        id: 'bamboo',
        tag: '植物',
        prompt: '竹子能长到几层楼高，却常被归为“草”，为什么？',
        options: ['它的茎中空有节，没有树木那样的年轮', '竹子一开花就会死', '竹子的叶子太细', '竹子没有根'],
        answer: 0,
        hint: '看看竹竿的里面。',
        explain: '竹子是禾本科的草本植物，茎为中空有节的草质茎，没有树木那样的年轮。',
      },
      {
        id: 'penguin-feet',
        tag: '动物',
        prompt: '企鹅整天站在冰面上，脚掌却不容易冻伤，为什么？',
        options: ['脚腕的血管互相缠绕，先给回流的冷血预热', '脚掌上没有神经', '脚上长满了厚厚的毛', '它一直在原地蹦跳'],
        answer: 0,
        hint: '冷血和暖血在脚腕处有个“热交换器”。',
        explain: '企鹅脚腕的动脉和静脉紧挨着，暖血先把热量传给回流的冷血，脚掌温度低却不易冻伤。',
      },
      {
        id: 'yellow-leaf',
        tag: '植物',
        prompt: '秋天树叶变黄，那些黄色色素其实从哪里来？',
        options: ['本来就在叶子里，只是平时被绿色盖住了', '秋天新长出来的', '是灰尘染上的', '从树根吸上来的'],
        answer: 0,
        hint: '绿色退场之后，谁露面了？',
        explain: '叶黄素等黄色色素一直都在，秋天叶绿素分解，绿色褪去，黄色才显现出来。',
      },
      {
        id: 'cat-flip',
        tag: '动物',
        prompt: '猫从高处落下时，常常能迅速调整成四脚着地，靠的是什么？',
        options: ['内耳平衡感配合灵活的脊柱快速扭转身体', '尾巴会喷出气流', '它的骨头像橡胶一样软', '落地前会瞬移'],
        answer: 0,
        hint: '这是猫的“翻正反射”。',
        explain: '猫依靠内耳平衡感判断方向，先转前半身再转后半身，用灵活脊柱完成翻正反射。',
      },
      {
        id: 'snail-trail',
        tag: '动物',
        prompt: '雨后的蜗牛爬过墙面，留下的那条亮亮的痕迹是什么？',
        options: ['腹足分泌的黏液', '蜗牛流出的汗', '普通的水迹', '蜗牛的小脚印'],
        answer: 0,
        hint: '它靠什么滑行并保护自己？',
        explain: '蜗牛用腹足分泌黏液来润滑和帮助爬行，黏液还能减少粗糙表面对身体的划伤。',
      },
    ],
  },
  words: {
    id: 'words',
    name: '文字戏法',
    subtitle: '汉字、数字和小谜语绕个弯',
    blurb: '答案就藏在字面里。别只盯着数字和字义，试着把它们当成图形或一句话来读。',
    riddles: [
      {
        id: 'add-stroke',
        tag: '汉字',
        prompt: '哪个字只在中间加一笔，就能变成“日”？',
        options: ['口', '目', '白', '田'],
        answer: 0,
        hint: '它只有三画，方方的。',
        explain: '“口”中间加一横就是“日”。“目”和“田”本来就不止三画。',
      },
      {
        id: 'three-sons',
        tag: '文字',
        prompt: '小明的爸爸有三个儿子：大毛、二毛，老三叫什么？',
        options: ['小明', '三毛', '小毛', '爸爸'],
        answer: 0,
        hint: '题目开头已经告诉你了。',
        explain: '“小明的爸爸有三个儿子”，说明小明就是第三个儿子，老三当然叫小明。',
      },
      {
        id: 'thermometer',
        tag: '观察',
        prompt: '什么东西天气越热，它反而“爬”得越高？',
        options: ['温度计里的液柱', '蜗牛', '公园里的小草', '天上的风筝'],
        answer: 0,
        hint: '它挂在墙上，用来量温度。',
        explain: '温度升高时液体受热膨胀，温度计里的液柱就会往上升。',
      },
      {
        id: 'chinese-number',
        tag: '数字',
        prompt: '一个数去掉前面一位是“十三”，去掉后面一位是“四十”，这个数是多少？',
        options: ['四十三', '三十四', '一百零三', '四十'],
        answer: 0,
        hint: '别把它当成阿拉伯数字写。',
        explain: '写成汉字“四十三”：去掉“四”剩“十三”，去掉“三”剩“四十”。',
      },
      {
        id: 'count-to-100',
        tag: '数字',
        prompt: '小华从 1 数到 100，为什么只数了 10 个数就到了 100？',
        options: ['他数的是 10、20、30……100', '他跳着乱数', '他把数字看错了', '他用了计算器'],
        answer: 0,
        hint: '每隔 10 数一次。',
        explain: '10、20、30 一直到 100，正好十个数字，就“数到 100”啦。',
      },
      {
        id: 'palindrome',
        tag: '汉字',
        prompt: '下面哪个词倒过来读，和正着读一模一样？',
        options: ['星星', '天空', '白云', '树木'],
        answer: 0,
        hint: '两个字完全相同。',
        explain: '“星星”倒过来还是“星星”，这种正读倒读都一样的词叫回文词。',
      },
      {
        id: 'ice-radical',
        tag: '汉字',
        prompt: '把“冰”字去掉左边的两点水，会变成什么字？',
        options: ['水', '木', '火', '土'],
        answer: 0,
        hint: '“冰”的右边本来就是个“水”字。',
        explain: '“冰”由两点水加“水”组成，去掉两点水就剩“水”。',
      },
      {
        id: 'rock-paper',
        tag: '逻辑',
        prompt: '三个小朋友玩石头剪刀布，最后谁也没赢，一定是平局吗？',
        options: ['不一定，可能三个人出了相同手势', '一定平局，没有别的可能', '一定有人作弊', '他们根本没开始玩'],
        answer: 0,
        hint: '三个人出一样的手势会怎样？',
        explain: '三个人都出同一种手势时彼此分不出胜负，也是平局；所以“谁也没赢”不等于只有一种情况。',
      },
    ],
  },
};

export const GADGET_BRAIN_PACK_IDS: readonly GadgetBrainPack[] = ['daily', 'nature', 'words'];
export const GADGET_BRAIN_MODE_IDS: readonly GadgetBrainMode[] = ['relaxed', 'challenge'];

export const GADGET_BRAIN_MODE_LABEL: Readonly<Record<GadgetBrainMode, string>> = {
  relaxed: '悠闲思考',
  challenge: '挑战脑力',
};

export interface GadgetBrainConfig {
  pack: GadgetBrainPack;
  mode: GadgetBrainMode;
}

export function normalizeConfigGadgetBrain(input?: { pack?: string; mode?: string } | null): GadgetBrainConfig {
  const pack = GADGET_BRAIN_PACK_IDS.includes(input?.pack as GadgetBrainPack) ? (input?.pack as GadgetBrainPack) : 'daily';
  const mode = GADGET_BRAIN_MODE_IDS.includes(input?.mode as GadgetBrainMode) ? (input?.mode as GadgetBrainMode) : 'relaxed';
  return { pack, mode };
}

export interface GadgetBrainQuestion {
  readonly riddle: GadgetBrainRiddle;
  readonly options: readonly string[];
  readonly answer: number;
}

export interface StateGadgetBrain {
  readonly pack: GadgetBrainPack;
  readonly mode: GadgetBrainMode;
  readonly seed: number;
  readonly total: number;
  readonly index: number;
  readonly questions: readonly GadgetBrainQuestion[];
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

export function buildGadgetBrainRound(pack: GadgetBrainPack, seed: number): GadgetBrainQuestion[] {
  const spec = GADGET_BRAIN_PACKS[pack];
  const ordered = pickRoundQuestions(spec.riddles, GADGET_BRAIN_TOTAL, thinkRng('gadget-brain:order', seed));
  return ordered.map((riddle) => {
    const picked = shuffleChoices(riddle.options, riddle.answer, thinkRng(`gadget-brain:choices:${riddle.id}`, seed));
    return { riddle, options: picked.options, answer: picked.answer };
  });
}

export function createStateGadgetBrain(input: Partial<GadgetBrainConfig> | undefined, seed: number): StateGadgetBrain {
  const cfg = normalizeConfigGadgetBrain(input);
  const cleanSeed = Math.floor(Number.isFinite(seed) ? seed : 1);
  const maxLives = cfg.mode === 'challenge' ? 2 : 3;
  return {
    pack: cfg.pack,
    mode: cfg.mode,
    seed: cleanSeed,
    total: GADGET_BRAIN_TOTAL,
    index: 0,
    questions: buildGadgetBrainRound(cfg.pack, cleanSeed),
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
    maxHints: GADGET_BRAIN_MAX_HINTS,
    totalHints: 0,
    revealed: false,
    elapsedMs: 0,
  };
}

export function currentGadgetBrainQuestion(state: StateGadgetBrain): GadgetBrainQuestion | null {
  return state.questions[state.index] ?? null;
}

export function gadgetBrainBaseScore(mode: GadgetBrainMode): number {
  return mode === 'challenge' ? 120 : 100;
}

export function gadgetBrainStars(state: StateGadgetBrain): 0 | 1 | 2 | 3 {
  return gradeStars(state.correct, state.total);
}

export type GadgetBrainAction =
  | { type: 'pick'; option: number }
  | { type: 'hint' }
  | { type: 'next' }
  | { type: 'tick'; ms: number }
  | { type: 'reset'; seed?: number };

function resetQuestionFields(state: StateGadgetBrain, index: number): StateGadgetBrain {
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

export function dispatchGadgetBrain(state: StateGadgetBrain, action: GadgetBrainAction): StateGadgetBrain {
  switch (action.type) {
    case 'pick': {
      if (state.status !== 'playing' || state.answered) return state;
      const q = currentGadgetBrainQuestion(state);
      if (!q) return state;
      const option = Math.floor(action.option);
      if (!Number.isInteger(option) || option < 0 || option >= q.options.length) return state;
      if (state.tried.includes(option)) return state;
      if (option === q.answer) {
        const nextStreak = state.streak + 1;
        const points = cluePoints({
          base: gadgetBrainBaseScore(state.mode),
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
      const out = lives <= 0;
      return {
        ...state,
        picked: option,
        tried: [...state.tried, option],
        lastCorrect: false,
        lastPoints: 0,
        lastEvent: out ? 'out-of-lives' : 'pick-wrong',
        lastAnswer: -1,
        wrong: state.wrong + 1,
        streak: 0,
        lives: Math.max(0, lives),
        status: out ? 'done' : 'playing',
        endedReason: out ? 'out-of-lives' : '',
      };
    }
    case 'hint': {
      if (state.status !== 'playing' || state.answered || state.revealed) return state;
      if (!currentGadgetBrainQuestion(state) || !canUseHint(state.hintsUsed, state.maxHints)) return state;
      return { ...state, hintsUsed: state.hintsUsed + 1, totalHints: state.totalHints + 1, revealed: true, lastEvent: 'hint' };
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
      return createStateGadgetBrain({ pack: state.pack, mode: state.mode }, seed);
    }
    default:
      return state;
  }
}

export function gadgetBrainSignature(cfg: GadgetBrainConfig, seed: number): string {
  return `gadget-brain:${cfg.pack}:${cfg.mode}:${seed}`;
}

/** 供构建期检查干扰项是否重复（tests 里也会断言）。 */
export function gadgetBrainOptionHealth(): { duplicate: string[] } {
  const duplicate: string[] = [];
  for (const pack of GADGET_BRAIN_PACK_IDS) {
    for (const riddle of GADGET_BRAIN_PACKS[pack].riddles) {
      const clean = buildChoices(riddle.options[riddle.answer], riddle.options, 4, thinkRng('health', 1));
      if (clean.options.length !== 4) duplicate.push(riddle.id);
    }
  }
  return { duplicate };
}