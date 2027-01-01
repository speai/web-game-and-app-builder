// Web 应用运行时层：按模板 slug 分发到 12 个单文件生成器（体积较大，工作台按需动态加载）
import { resolveWebOptions, type WebAppConfig } from './meta';
import { renderPomodoro } from './templates/pomodoro';
import { renderUnitConverter } from './templates/unit-converter';
import { renderFlashcards } from './templates/flashcards';
import { renderEventLanding } from './templates/event-landing';
import { renderWhiteNoise } from './templates/white-noise';
import { renderCoverStudio } from './templates/cover-studio';
import { renderCountdown } from './templates/countdown';
import { renderQuiz } from './templates/quiz';
import { renderInvitation } from './templates/invitation';
import { renderPortfolio } from './templates/portfolio';
import { renderSplitBill } from './templates/split-bill';
import { renderColorPalette } from './templates/color-palette';

function num(o: Record<string, string | number | boolean>, key: string, fallback: number): number {
  const v = o[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}
function str(o: Record<string, string | number | boolean>, key: string, fallback: string): string {
  const v = o[key];
  return typeof v === 'string' ? v : fallback;
}
function bool(o: Record<string, string | number | boolean>, key: string, fallback: boolean): boolean {
  const v = o[key];
  return typeof v === 'boolean' ? v : fallback;
}

export function renderWebApp(slug: string, cfg: WebAppConfig): string {
  const o = resolveWebOptions(slug, cfg.options);
  const base = {
    name: cfg.name,
    tagline: cfg.tagline,
    description: cfg.description,
    theme: cfg.theme,
    lang: cfg.lang,
  };
  switch (slug) {
    case 'pomodoro':
      return renderPomodoro({
        ...base,
        options: {
          focusMin: num(o, 'focusMin', 25),
          shortBreak: num(o, 'shortBreak', 5),
          longBreak: num(o, 'longBreak', 15),
          rounds: num(o, 'rounds', 4),
          chime: bool(o, 'chime', true),
          chimeStyle: str(o, 'chimeStyle', 'bell'),
          autoStart: bool(o, 'autoStart', false),
        },
      });
    case 'unit-converter':
      return renderUnitConverter({
        ...base,
        options: {
          defaultCategory: str(o, 'defaultCategory', 'length'),
          decimals: num(o, 'decimals', 4),
          showFormula: bool(o, 'showFormula', true),
          quickValues: bool(o, 'quickValues', true),
        },
      });
    case 'flashcards':
      return renderFlashcards({
        ...base,
        options: {
          deck: str(o, 'deck', 'web'),
          shuffle: bool(o, 'shuffle', true),
          dailyGoal: num(o, 'dailyGoal', 10),
          autoAdvance: bool(o, 'autoAdvance', true),
        },
      });
    case 'event-landing':
      return renderEventLanding({
        ...base,
        options: {
          eventDate: str(o, 'eventDate', '2027-06-18 19:30'),
          venue: str(o, 'venue', 'West Bund Dome · Shanghai'),
          ctaLabel: str(o, 'ctaLabel', 'Reserve a seat'),
          layout: str(o, 'layout', 'spotlight'),
          showCountdown: bool(o, 'showCountdown', true),
          showAgenda: bool(o, 'showAgenda', true),
        },
      });
    case 'white-noise':
      return renderWhiteNoise({
        ...base,
        options: {
          sound: str(o, 'sound', 'rain'),
          layer: str(o, 'layer', 'none'),
          volume: str(o, 'volume', 'medium'),
          timerMin: num(o, 'timerMin', 30),
          fadeOut: bool(o, 'fadeOut', true),
        },
      });
    case 'cover-studio':
      return renderCoverStudio({
        ...base,
        options: {
          ratio: str(o, 'ratio', '4:5'),
          kicker: str(o, 'kicker', 'SPECFORGE PRESENTS'),
          palette: str(o, 'palette', 'aurora'),
          style: str(o, 'style', 'editorial'),
          align: str(o, 'align', 'left'),
          texture: bool(o, 'texture', true),
        },
      });
    case 'countdown':
      return renderCountdown({
        ...base,
        options: {
          label: str(o, 'label', 'Launch Day'),
          targetDate: str(o, 'targetDate', '2027-12-31T23:59'),
          style: str(o, 'style', 'digital'),
          showSeconds: bool(o, 'showSeconds', true),
        },
      });
    case 'quiz':
      return renderQuiz({
        ...base,
        options: {
          questionCount: num(o, 'questionCount', 5),
          shuffle: bool(o, 'shuffle', true),
          showExplain: bool(o, 'showExplain', true),
          passScore: num(o, 'passScore', 60),
        },
      });
    case 'invitation':
      return renderInvitation({
        ...base,
        options: {
          hostNames: str(o, 'hostNames', 'Lin & Yu'),
          eventDate: str(o, 'eventDate', '2027-10-01T18:00'),
          venue: str(o, 'venue', 'Garden Hall · Shanghai'),
          message: str(o, 'message', 'Together with joy, we invite you to celebrate with us.'),
          style: str(o, 'style', 'floral'),
          showRsvp: bool(o, 'showRsvp', true),
        },
      });
    case 'portfolio':
      return renderPortfolio({
        ...base,
        options: {
          owner: str(o, 'owner', 'Avery Chen'),
          role: str(o, 'role', 'Product Designer & Creative Developer'),
          layout: str(o, 'layout', 'grid'),
          accent: str(o, 'accent', 'cobalt'),
          showContact: bool(o, 'showContact', true),
        },
      });
    case 'split-bill':
      return renderSplitBill({
        ...base,
        options: {
          currency: str(o, 'currency', 'cny'),
          total: num(o, 'total', 268),
          tipPct: num(o, 'tipPct', 10),
          people: num(o, 'people', 4),
          roundUp: bool(o, 'roundUp', false),
        },
      });
    case 'color-palette':
      return renderColorPalette({
        ...base,
        options: {
          baseColor: str(o, 'baseColor', '#5b8def'),
          harmony: str(o, 'harmony', 'analogous'),
          count: num(o, 'count', 5),
          format: str(o, 'format', 'hex'),
          showContrast: bool(o, 'showContrast', true),
        },
      });
    default:
      throw new Error(`未知的 Web 应用模板：${slug}`);
  }
}
