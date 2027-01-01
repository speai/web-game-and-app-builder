// Web 应用运行时分发层（App Kit 2.0）：60 个模板全部按 slug 动态 import，V8 自动分包；
// 旧 12 个经典模板保持显式选项映射；48 个奇趣模板由 Curio Kit 2.0 渲染，选项已由适配器按 schema 解析。
import type { OptionValue, WebAppConfig } from './meta';

type AnyRenderer = (input: any) => string;
type ModuleMap = Record<string, unknown>;

const LOADERS: Record<string, () => Promise<ModuleMap>> = {
  'pomodoro': () => import('./templates/pomodoro'),
  'unit-converter': () => import('./templates/unit-converter'),
  'flashcards': () => import('./templates/flashcards'),
  'event-landing': () => import('./templates/event-landing'),
  'white-noise': () => import('./templates/white-noise'),
  'cover-studio': () => import('./templates/cover-studio'),
  'countdown': () => import('./templates/countdown'),
  'quiz': () => import('./templates/quiz'),
  'invitation': () => import('./templates/invitation'),
  'portfolio': () => import('./templates/portfolio'),
  'split-bill': () => import('./templates/split-bill'),
  'color-palette': () => import('./templates/color-palette'),
  'sound-garden': () => import('./templates/sound-garden'),
  'mood-weather': () => import('./templates/mood-weather'),
  'paper-theater': () => import('./templates/paper-theater'),
  'word-aquarium': () => import('./templates/word-aquarium'),
  'dream-luggage': () => import('./templates/dream-luggage'),
  'dice-tower': () => import('./templates/dice-tower'),
  'human-manual': () => import('./templates/human-manual'),
  'nonsense-bureau': () => import('./templates/nonsense-bureau'),
  'pocket-galaxy': () => import('./templates/pocket-galaxy'),
  'breath-conductor': () => import('./templates/breath-conductor'),
  'neologism-forge': () => import('./templates/neologism-forge'),
  'ink-observatory': () => import('./templates/ink-observatory'),
  'hanzi-autopsy': () => import('./templates/hanzi-autopsy'),
  'chord-compass': () => import('./templates/chord-compass'),
  'function-garden': () => import('./templates/function-garden'),
  'biased-dice': () => import('./templates/biased-dice'),
  'memory-palace': () => import('./templates/memory-palace'),
  'rubber-band': () => import('./templates/rubber-band'),
  'measure-zoo': () => import('./templates/measure-zoo'),
  'awkward-museum': () => import('./templates/awkward-museum'),
  'wish-freezer': () => import('./templates/wish-freezer'),
  'reverse-day': () => import('./templates/reverse-day'),
  'meeting-zoo': () => import('./templates/meeting-zoo'),
  'weekday8': () => import('./templates/weekday8'),
  'pixel-atelier': () => import('./templates/pixel-atelier'),
  'type-walk': () => import('./templates/type-walk'),
  'marble-records': () => import('./templates/marble-records'),
  'monster-tailor': () => import('./templates/monster-tailor'),
  'poem-vending': () => import('./templates/poem-vending'),
  'weathering-type': () => import('./templates/weathering-type'),
  'cosmic-lost-found': () => import('./templates/cosmic-lost-found'),
  'sentence-herbarium': () => import('./templates/sentence-herbarium'),
  'string-art': () => import('./templates/string-art'),
  'beat-blocks': () => import('./templates/beat-blocks'),
  'name-loom': () => import('./templates/name-loom'),
  'kaleido': () => import('./templates/kaleido'),
  'ant-trails': () => import('./templates/ant-trails'),
  'cymatics-sand': () => import('./templates/cymatics-sand'),
  'echo-cave': () => import('./templates/echo-cave'),
  'gravity-paint': () => import('./templates/gravity-paint'),
  'cellular-loom': () => import('./templates/cellular-loom'),
  'subscription-monsters': () => import('./templates/subscription-monsters'),
  'life-nutrition': () => import('./templates/life-nutrition'),
  'sundial': () => import('./templates/sundial'),
  'secret-base': () => import('./templates/secret-base'),
  'party-badge': () => import('./templates/party-badge'),
  'game-press-kit': () => import('./templates/game-press-kit'),
  'today-cinema': () => import('./templates/today-cinema'),
};

export function webAppSlugs(): string[] {
  return Object.keys(LOADERS);
}

function num(o: Record<string, OptionValue>, key: string, fallback: number): number {
  const v = o[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}
function str(o: Record<string, OptionValue>, key: string, fallback: string): string {
  const v = o[key];
  return typeof v === 'string' ? v : fallback;
}
function bool(o: Record<string, OptionValue>, key: string, fallback: boolean): boolean {
  const v = o[key];
  return typeof v === 'boolean' ? v : fallback;
}

/** 旧 12 个模板的导出函数名与显式选项映射（未传值时用默认值，兼容直接调用）。 */
const LEGACY: Record<string, { fn: string; options: (o: Record<string, OptionValue>) => Record<string, unknown> }> = {
  'pomodoro': { fn: 'renderPomodoro', options: (o) => ({
    focusMin: num(o, 'focusMin', 25), shortBreak: num(o, 'shortBreak', 5), longBreak: num(o, 'longBreak', 15),
    rounds: num(o, 'rounds', 4), chime: bool(o, 'chime', true), chimeStyle: str(o, 'chimeStyle', 'bell'), autoStart: bool(o, 'autoStart', false),
  }) },
  'unit-converter': { fn: 'renderUnitConverter', options: (o) => ({
    defaultCategory: str(o, 'defaultCategory', 'length'), decimals: num(o, 'decimals', 4),
    showFormula: bool(o, 'showFormula', true), quickValues: bool(o, 'quickValues', true),
  }) },
  'flashcards': { fn: 'renderFlashcards', options: (o) => ({
    deck: str(o, 'deck', 'web'), shuffle: bool(o, 'shuffle', true), dailyGoal: num(o, 'dailyGoal', 10), autoAdvance: bool(o, 'autoAdvance', true),
  }) },
  'event-landing': { fn: 'renderEventLanding', options: (o) => ({
    eventDate: str(o, 'eventDate', '2027-06-18 19:30'), venue: str(o, 'venue', 'West Bund Dome · Shanghai'),
    ctaLabel: str(o, 'ctaLabel', 'Reserve a seat'), layout: str(o, 'layout', 'spotlight'),
    showCountdown: bool(o, 'showCountdown', true), showAgenda: bool(o, 'showAgenda', true),
  }) },
  'white-noise': { fn: 'renderWhiteNoise', options: (o) => ({
    sound: str(o, 'sound', 'rain'), layer: str(o, 'layer', 'none'), volume: str(o, 'volume', 'medium'),
    timerMin: num(o, 'timerMin', 30), fadeOut: bool(o, 'fadeOut', true),
  }) },
  'cover-studio': { fn: 'renderCoverStudio', options: (o) => ({
    ratio: str(o, 'ratio', '4:5'), kicker: str(o, 'kicker', 'SPECFORGE PRESENTS'), palette: str(o, 'palette', 'aurora'),
    style: str(o, 'style', 'editorial'), align: str(o, 'align', 'left'), texture: bool(o, 'texture', true),
  }) },
  'countdown': { fn: 'renderCountdown', options: (o) => ({
    label: str(o, 'label', 'Launch Day'), targetDate: str(o, 'targetDate', '2027-12-31T23:59'),
    style: str(o, 'style', 'digital'), showSeconds: bool(o, 'showSeconds', true),
  }) },
  'quiz': { fn: 'renderQuiz', options: (o) => ({
    questionCount: num(o, 'questionCount', 5), shuffle: bool(o, 'shuffle', true),
    showExplain: bool(o, 'showExplain', true), passScore: num(o, 'passScore', 60),
  }) },
  'invitation': { fn: 'renderInvitation', options: (o) => ({
    hostNames: str(o, 'hostNames', 'Lin & Yu'), eventDate: str(o, 'eventDate', '2027-10-01T18:00'),
    venue: str(o, 'venue', 'Garden Hall · Shanghai'), message: str(o, 'message', 'Together with joy, we invite you to celebrate with us.'),
    style: str(o, 'style', 'floral'), showRsvp: bool(o, 'showRsvp', true),
  }) },
  'portfolio': { fn: 'renderPortfolio', options: (o) => ({
    owner: str(o, 'owner', 'Avery Chen'), role: str(o, 'role', 'Product Designer & Creative Developer'),
    layout: str(o, 'layout', 'grid'), accent: str(o, 'accent', 'cobalt'), showContact: bool(o, 'showContact', true),
  }) },
  'split-bill': { fn: 'renderSplitBill', options: (o) => ({
    currency: str(o, 'currency', 'cny'), total: num(o, 'total', 268), tipPct: num(o, 'tipPct', 10),
    people: num(o, 'people', 4), roundUp: bool(o, 'roundUp', false),
  }) },
  'color-palette': { fn: 'renderColorPalette', options: (o) => ({
    baseColor: str(o, 'baseColor', '#5b8def'), harmony: str(o, 'harmony', 'analogous'), count: num(o, 'count', 5),
    format: str(o, 'format', 'hex'), showContrast: bool(o, 'showContrast', true),
  }) },
};

/** 每个模板入口的导出函数名（动态模块只导出 render*，此处显式列出避免依赖命名约定）。 */
const EXPORTS: Record<string, string> = {
  'pomodoro': 'renderPomodoro', 'unit-converter': 'renderUnitConverter', 'flashcards': 'renderFlashcards',
  'event-landing': 'renderEventLanding', 'white-noise': 'renderWhiteNoise', 'cover-studio': 'renderCoverStudio',
  'countdown': 'renderCountdown', 'quiz': 'renderQuiz', 'invitation': 'renderInvitation', 'portfolio': 'renderPortfolio',
  'split-bill': 'renderSplitBill', 'color-palette': 'renderColorPalette',
  'sound-garden': 'renderSoundGarden', 'mood-weather': 'renderMoodWeather', 'paper-theater': 'renderPaperTheater',
  'word-aquarium': 'renderWordAquarium', 'dream-luggage': 'renderDreamLuggage', 'dice-tower': 'renderDiceTower',
  'human-manual': 'renderHumanManual', 'nonsense-bureau': 'renderNonsenseBureau', 'pocket-galaxy': 'renderPocketGalaxy',
  'breath-conductor': 'renderBreathConductor', 'neologism-forge': 'renderNeologismForge', 'ink-observatory': 'renderInkObservatory',
  'hanzi-autopsy': 'renderHanziAutopsy', 'chord-compass': 'renderChordCompass', 'function-garden': 'renderFunctionGarden',
  'biased-dice': 'renderBiasedDice', 'memory-palace': 'renderMemoryPalace', 'rubber-band': 'renderRubberBand',
  'measure-zoo': 'renderMeasureZoo', 'awkward-museum': 'renderAwkwardMuseum', 'wish-freezer': 'renderWishFreezer',
  'reverse-day': 'renderReverseDay', 'meeting-zoo': 'renderMeetingZoo', 'weekday8': 'renderWeekday8',
  'pixel-atelier': 'renderPixelAtelier', 'type-walk': 'renderTypeWalk', 'marble-records': 'renderMarbleRecords',
  'monster-tailor': 'renderMonsterTailor', 'poem-vending': 'renderPoemVending', 'weathering-type': 'renderWeatheringType',
  'cosmic-lost-found': 'renderCosmicLostFound', 'sentence-herbarium': 'renderSentenceHerbarium', 'string-art': 'renderStringArt',
  'beat-blocks': 'renderBeatBlocks', 'name-loom': 'renderNameLoom', 'kaleido': 'renderKaleido',
  'ant-trails': 'renderAntTrails', 'cymatics-sand': 'renderCymaticsSand', 'echo-cave': 'renderEchoCave',
  'gravity-paint': 'renderGravityPaint', 'cellular-loom': 'renderCellularLoom', 'subscription-monsters': 'renderSubscriptionMonsters',
  'life-nutrition': 'renderLifeNutrition', 'sundial': 'renderSundial', 'secret-base': 'renderSecretBase',
  'party-badge': 'renderPartyBadge', 'game-press-kit': 'renderGamePressKit', 'today-cinema': 'renderTodayCinema',
};

export async function renderWebApp(slug: string, cfg: WebAppConfig): Promise<string> {
  const base = { name: cfg.name, tagline: cfg.tagline, description: cfg.description, theme: cfg.theme, lang: cfg.lang };
  const loader = LOADERS[slug];
  if (!loader) throw new Error(`未知的 Web 应用模板：${slug}`);
  const mod = await loader();
  const fn = mod[EXPORTS[slug] ?? ''] as AnyRenderer | undefined;
  if (typeof fn !== 'function') throw new Error(`Web 应用模板缺少导出函数：${slug}`);
  const legacy = LEGACY[slug];
  const options = legacy ? legacy.options(cfg.options ?? {}) : (cfg.options ?? {});
  return fn({ ...base, options });
}
