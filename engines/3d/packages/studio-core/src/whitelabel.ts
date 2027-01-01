// 白标运行时生成器（纯函数）：把 GameConfig 变成 CSS 变量 / skin 规则 / canvas 调色 / index.html / manifest / 许可页。
// 浏览器端运行时（@games3d/ui 的 applyWhitelabel）与 Studio 导出共用这里的同一套规则，避免“预览一套、导出另一套”。

import { deriveAccent, hexToRgb, mixHex, normalizeHex, rgba } from './color.js';
import { configDigest, GENERATOR_NAME, type GameConfig } from './config.js';
import { STUDIO_STYLE_PACKS, STUDIO_THEMES, type ThemeTokens } from './theme.js';
import { getTemplate, describeOption, type CanonicalToken, type TemplateManifest, type TemplateSlug } from './templates.js';

export interface ResolvedTheme {
  tokens: ThemeTokens;
  accent: ReturnType<typeof deriveAccent>;
  accent2: string;
  accent2Soft: string;
  pop: string;
  popSoft: string;
  cool: string;
  /** 一组规范 token（含白标派生值） */
  v: Record<CanonicalToken, string>;
  canvasFilter: string;
  mode: 'light' | 'dark';
}

/** 把模板 + 配置解析成具体颜色值；不写 DOM。 */
export function resolveTheme(slug: TemplateSlug, config: GameConfig): ResolvedTheme {
  const template = getTemplate(slug);
  if (!template) throw new RangeError(`unknown template: ${slug}`);
  const tokens = STUDIO_THEMES[config.theme] ?? STUDIO_THEMES[template.defaultTheme];
  const accent = deriveAccent(config.accent, tokens.bg, tokens.mode);
  // 第二强调色：沿用主题高光（各主题内已校准与底色的对比度）
  const highlight = normalizeHex(tokens.highlight) ?? '#ffd166';
  const accent2 = highlight;
  const pop = mixHex(accent.base, highlight, 0.5);
  const cool = mixHex(accent.base, '#7fd8ff', 0.5);
  const panelAlpha = tokens.mode === 'light' ? 0.92 : 0.82;
  const pillAlpha = tokens.mode === 'light' ? 0.86 : 0.7;
  const v: Record<CanonicalToken, string> = {
    bg: tokens.bg,
    surface: tokens.surface,
    surfaceDeep: tokens.mode === 'light' ? mixHex(tokens.surface, tokens.bg, 0.55) : mixHex(tokens.surface, '#000000', 0.28),
    surfaceGlass: rgba(tokens.surface, tokens.mode === 'light' ? 0.86 : 0.78),
    surfaceGlassDeep: rgba(tokens.bg, tokens.mode === 'light' ? 0.82 : 0.88),
    ink: tokens.ink,
    inkSoft: tokens.inkSoft,
    inkFaint: rgba(tokens.ink, 0.52),
    line: tokens.line,
    lineStrong: rgba(tokens.ink, tokens.mode === 'light' ? 0.24 : 0.28),
    accent: accent.base,
    accentTop: accent.top,
    accentStrong: accent.strong,
    accentInk: accent.ink,
    accentSoft: accent.soft,
    accent2,
    accent2Soft: rgba(highlight, 0.22),
    panel: rgba(tokens.surface, panelAlpha),
    pill: rgba(tokens.surface, pillAlpha),
  };
  return {
    tokens,
    accent,
    accent2,
    accent2Soft: rgba(accent2, 0.22),
    pop,
    popSoft: rgba(pop, 0.24),
    cool,
    v,
    canvasFilter: studioFilterFor(config.stylePack),
    mode: tokens.mode,
  };
}

function studioFilterFor(stylePack: GameConfig['stylePack']): string {
  return STUDIO_STYLE_PACKS[stylePack]?.canvasFilter ?? 'none';
}

/** 应用 CSS 变量（--hp-* / --wh-* / --tm-* / --lr-*）以及给 skin 用的 --wl-*。 */
export function buildThemeVars(slug: TemplateSlug, config: GameConfig): Record<string, string> {
  const template = getTemplate(slug)!;
  const rt = resolveTheme(slug, config);
  const out: Record<string, string> = {
    '--wl-bg': rt.v.bg,
    '--wl-surface': rt.v.surface,
    '--wl-surface-deep': rt.v.surfaceDeep,
    '--wl-surface-glass': rt.v.surfaceGlass,
    '--wl-surface-glass-deep': rt.v.surfaceGlassDeep,
    '--wl-ink': rt.v.ink,
    '--wl-ink-soft': rt.v.inkSoft,
    '--wl-line': rt.v.line,
    '--wl-line-strong': rt.v.lineStrong,
    '--wl-accent': rt.v.accent,
    '--wl-accent-top': rt.v.accentTop,
    '--wl-accent-strong': rt.v.accentStrong,
    '--wl-accent-ink': rt.v.accentInk,
    '--wl-accent-soft': rt.v.accentSoft,
    '--wl-accent2': rt.accent2,
    '--wl-accent2-soft': rt.accent2Soft,
    '--wl-pop': rt.pop,
    '--wl-pop-soft': rt.popSoft,
    '--wl-cool': rt.cool,
    '--wl-panel': rt.v.panel,
    '--wl-pill': rt.v.pill,
    '--wl-filter': rt.canvasFilter,
  };
  for (const [cssVar, token] of Object.entries(template.cssVars)) {
    out[cssVar] = token === 'accent2' ? rt.accent2 : token === 'accent2Soft' ? rt.accent2Soft : rt.v[token];
  }
  // 各模板里 $prefix-ice 等变量期望偏冷的点缀色，统一用 cool
  out[cssVarFor(slug, 'ice')] = rt.cool;
  out[cssVarFor(slug, 'mint')] = slug === 'lane-runner' ? rt.v.accent : rt.accent2;
  return out;
}

function cssVarFor(slug: TemplateSlug, kind: 'ice' | 'mint'): string {
  if (slug === 'hoops') return `--hp-${kind}`;
  if (slug === 'whack3d') return `--wh-${kind}`;
  if (slug === 'match3-3d') return `--m3-${kind}`;
  if (slug === 'tilt-maze') return kind === 'mint' ? '--tm-jade' : '--tm-jade';
  return kind === 'mint' ? '--lr-mint' : '--lr-cyan';
}

function skinRules(slug: TemplateSlug, rt: ResolvedTheme): string {
  const template = getTemplate(slug)!;
  // 把模板自己的 :root token 映射一并写入白标样式（此前只在未使用的 buildThemeVars 里生成，导致无专属分支的模板白标不生效）
  const appVarLines = Object.entries(template.cssVars)
    .map(([cssVar, token]) => `  ${cssVar}: ${token === 'accent2' ? rt.accent2 : token === 'accent2Soft' ? rt.accent2Soft : rt.v[token]};`)
    .join('\n');
  const vars = `:root {\n${Object.entries({
    '--wl-bg': rt.v.bg,
    '--wl-surface': rt.v.surface,
    '--wl-surface-deep': rt.v.surfaceDeep,
    '--wl-surface-glass': rt.v.surfaceGlass,
    '--wl-surface-glass-deep': rt.v.surfaceGlassDeep,
    '--wl-ink': rt.v.ink,
    '--wl-ink-soft': rt.v.inkSoft,
    '--wl-line': rt.v.line,
    '--wl-line-strong': rt.v.lineStrong,
    '--wl-accent': rt.v.accent,
    '--wl-accent-top': rt.v.accentTop,
    '--wl-accent-strong': rt.v.accentStrong,
    '--wl-accent-ink': rt.v.accentInk,
    '--wl-accent-soft': rt.v.accentSoft,
    '--wl-accent2': rt.accent2,
    '--wl-accent2-soft': rt.accent2Soft,
    '--wl-pop': rt.pop,
    '--wl-pop-soft': rt.popSoft,
    '--wl-cool': rt.cool,
    '--wl-panel': rt.v.panel,
    '--wl-pill': rt.v.pill,
  })
    .map(([k, v]) => `  ${k}: ${v};`)
    .join('\n')}${appVarLines ? `\n${appVarLines}` : ''}\n}`;
  const filterRule = `\ncanvas#gl, canvas.game-canvas { filter: ${rt.canvasFilter} !important; }`;
  if (slug === 'hoops' || slug === 'whack3d') {
    const p = slug === 'hoops' ? 'hp' : 'wh';
    return `${vars}${filterRule}
.game-root { color-scheme: ${rt.mode}; background: var(--wl-bg) !important; color: var(--wl-ink) !important; }
.game-root .${p}-btn--primary { background: linear-gradient(180deg, var(--wl-accent-top), var(--wl-accent-strong)) !important; color: var(--wl-accent-ink) !important; box-shadow: 0 6px 18px var(--wl-accent-soft), inset 0 -2px 0 rgba(0, 0, 0, 0.22) !important; }
.game-root .${p}-seg__btn.is-on { background: linear-gradient(180deg, var(--wl-accent-top), var(--wl-accent-strong)) !important; color: var(--wl-accent-ink) !important; box-shadow: 0 3px 10px var(--wl-accent-soft) !important; }
.game-root .${p}-switch[data-on='1'] > i { background: linear-gradient(180deg, var(--wl-accent-top), var(--wl-accent-strong)) !important; }
.game-root .${p}-brand__kicker { color: var(--wl-accent) !important; }
.game-root .${p}-brand__title { color: var(--wl-ink) !important; text-shadow: 0 2px 0 rgba(0, 0, 0, 0.22), 0 0 26px var(--wl-accent-soft) !important; }
.game-root .${p}-card { background: linear-gradient(180deg, var(--wl-surface), var(--wl-surface-deep)) !important; border-color: var(--wl-line) !important; color: var(--wl-ink) !important; }
.game-root .${p}-card__title, .game-root .${p}-sheet__title { color: var(--wl-ink) !important; }
.game-root .${p}-mode { background: linear-gradient(135deg, var(--wl-surface-glass), var(--wl-surface-glass-deep)) !important; border-color: var(--wl-line) !important; color: var(--wl-ink) !important; }
.game-root .${p}-mode__desc, .game-root .${p}-card__note { color: var(--wl-ink-soft) !important; }
`;
  }
  if (slug === 'tilt-maze') {
    return `${vars}${filterRule}
html body { color-scheme: ${rt.mode}; background: var(--wl-bg) !important; color: var(--wl-ink) !important; }
.tm-btn--primary { background: linear-gradient(180deg, var(--wl-accent-top) 0%, var(--wl-accent) 48%, var(--wl-accent-strong) 100%) !important; color: var(--wl-accent-ink) !important; border-color: var(--wl-accent-top) !important; box-shadow: 0 12px 28px var(--wl-accent-soft), inset 0 1px 0 rgba(255, 255, 255, 0.5) !important; }
.tm-seg__btn.is-active { background: linear-gradient(180deg, var(--wl-accent-top), var(--wl-accent-strong)) !important; color: var(--wl-accent-ink) !important; box-shadow: 0 4px 12px var(--wl-accent-soft) !important; }
.tm-brand__title { color: var(--wl-ink) !important; }
.tm-brand__sub { color: var(--wl-accent) !important; }
.tm-panel { background: var(--wl-panel) !important; border-color: var(--wl-line) !important; }
.tm-chip { background: var(--wl-pill) !important; border-color: var(--wl-line) !important; }
`;
  }
  if (slug === 'match3-3d') {
    return `${vars}${filterRule}
.game-root { color-scheme: ${rt.mode}; background: var(--wl-bg) !important; }
.m3-hero .hop-title { color: var(--wl-ink) !important; text-shadow: 0 2px 0 rgba(0, 0, 0, 0.22), 0 0 26px var(--wl-accent-soft) !important; }
.m3-hero .hop-kicker { color: var(--wl-accent) !important; }
.m3-hero .hop-tagline { color: var(--wl-ink-soft) !important; }
.m3-dock { background: var(--wl-surface-glass) !important; border-color: var(--wl-line) !important; }
.hop-primary-btn { background: linear-gradient(180deg, var(--wl-accent-top), var(--wl-accent-strong)) !important; color: var(--wl-accent-ink) !important; box-shadow: 0 8px 22px var(--wl-accent-soft) !important; }
.m3-goal { background: var(--wl-surface-glass) !important; border-color: var(--wl-line) !important; }
.m3-goal-bar > i { background: linear-gradient(90deg, var(--wl-accent2), var(--wl-accent)) !important; }
`;
  }
  // lane-runner
  if (slug === 'rhythm3d') {
    // 立体音轨：白标强调色 / 墨色覆盖 UI 强调色（三舞台灯光主题仍由场景 data-theme 驱动）
    return `${vars}${filterRule}
#app, #app[data-theme='neon'], #app[data-theme='cyber'], #app[data-theme='cosmic'] { color-scheme: ${rt.mode}; color: var(--r-ink, var(--wl-ink)) !important; --accent: var(--r-accent, var(--wl-accent)) !important; --accent2: var(--r-accent-2, var(--wl-accent2)) !important; --ink: var(--r-ink, var(--wl-ink)) !important; }
#app .cta, #app .seg-btn.is-active, #app .mode-tab.is-active, #app .hud-progress span { background: linear-gradient(100deg, var(--r-accent, var(--wl-accent)), var(--r-accent-2, var(--wl-accent2))) !important; color: ${rt.v.accentInk} !important; }
#app .brand-sub, #app .mode-tab.is-active, #app .result-newbest { color: var(--r-accent, var(--wl-accent)) !important; }
#app .menu-panel, #app .modal, #app .result-sheet { border-color: var(--r-line, var(--wl-line)) !important; }
`;
  }
  if (slug === 'room-decor') {
    // 房间装扮：白标强调色 / 墨色覆盖到 rm-* token（房间与灯光主题仍由 app 内数据驱动）
    return `${vars}${filterRule}
#app.game-root { color-scheme: ${rt.mode}; color: var(--wl-ink) !important; --ink: var(--wl-ink) !important; --ink-soft: var(--wl-ink-soft) !important; --line: var(--wl-line) !important; --accent: var(--wl-accent) !important; --accent-soft: var(--wl-accent-soft) !important; --panel: var(--wl-panel) !important; }
#app .rm-cta, #app .rm-cat.is-active, #app .rm-seg-btn.is-on, #app .rm-btn--primary, #app .rm-hint-done, #app .rm-switch.is-on { background: linear-gradient(135deg, var(--wl-accent-top), var(--wl-accent-strong)) !important; color: var(--wl-accent-ink) !important; }
#app .rm-brandsub, #app .rm-menu-kicker, #app .rm-mode-meta, #app .rm-card-text small, #app .rm-decor-sec h3, #app .rm-setgroup h3 { color: var(--wl-accent) !important; }
#app .rm-menu-bottom, #app .rm-modal, #app .rm-badge, #app .rm-goals-toggle { border-color: var(--wl-line) !important; }
`;
  }
  if (slug === 'kart-lap') {
    // 迷你卡丁：白标强调色 / 墨色 / 面板覆盖到 kl-* token（三主题 3D 场景氛围仍由赛道切换驱动）
    return `${vars}${filterRule}
#app.game-root { color-scheme: ${rt.mode}; color: var(--wl-ink) !important; --kl-ink: var(--wl-ink) !important; --kl-ink-soft: var(--wl-ink-soft) !important; --kl-line: var(--wl-line) !important; --kl-accent: var(--wl-accent) !important; --kl-accent2: var(--wl-accent2) !important; --kl-accent-soft: var(--wl-accent-soft) !important; --kl-panel: var(--wl-surface-glass) !important; --kl-panel-deep: var(--wl-surface-glass-deep) !important; }
#app .kl-btn--primary, #app .kl-cta.kl-btn--primary { background: linear-gradient(180deg, var(--wl-accent-top), var(--wl-accent-strong)) !important; color: var(--wl-accent-ink) !important; border-color: var(--wl-accent-top) !important; box-shadow: 0 10px 28px var(--wl-accent-soft), inset 0 1px 0 rgba(255, 255, 255, 0.45) !important; }
#app .kl-seg__btn.is-on { background: linear-gradient(180deg, var(--wl-accent-top), var(--wl-accent-strong)) !important; color: var(--wl-accent-ink) !important; box-shadow: 0 3px 10px var(--wl-accent-soft) !important; }
#app .kl-switch[data-on='1'] { background: var(--wl-accent) !important; }
#app .kl-card { background: linear-gradient(180deg, var(--wl-surface), var(--wl-surface-deep)) !important; border-color: var(--wl-line) !important; color: var(--wl-ink) !important; }
#app .kl-mode { background: linear-gradient(135deg, var(--wl-surface-glass), var(--wl-surface-glass-deep)) !important; border-color: var(--wl-line) !important; color: var(--wl-ink) !important; }
#app .kl-mode.is-on { background: linear-gradient(135deg, var(--wl-accent-top), var(--wl-accent-strong)) !important; color: var(--wl-accent-ink) !important; }
#app .kl-mode.is-on em { color: var(--wl-accent-ink) !important; opacity: 0.8; }
#app .kl-panel { background: linear-gradient(170deg, var(--wl-surface), var(--wl-surface-deep)) !important; border-color: var(--wl-line) !important; color: var(--wl-ink) !important; }
#app .kl-hero { background: linear-gradient(160deg, var(--wl-surface-glass), var(--wl-surface-glass-deep)) !important; border-color: var(--wl-line) !important; }
#app .kl-brand-kicker, #app .kl-hud-laptime, #app .kl-hud.is-final .kl-hud-lap { color: var(--wl-accent) !important; }
#app .kl-brand-title { color: var(--wl-ink) !important; text-shadow: 0 3px 0 rgba(0, 0, 0, 0.22), 0 6px 26px var(--wl-accent-soft) !important; }
#app .kl-track-card.is-on { border-color: var(--wl-accent) !important; }
#app .kl-hud-pos { background: linear-gradient(135deg, var(--wl-accent), var(--wl-accent-strong)) !important; color: var(--wl-accent-ink) !important; }
#app .kl-touch-drift { background: radial-gradient(circle at 35% 28%, rgba(255, 255, 255, 0.5), var(--wl-accent) 62%, var(--wl-accent-strong) 100%) !important; color: var(--wl-accent-ink) !important; }
#app .kl-speed-bar > i, #app .kl-drift-bar > i { background: linear-gradient(90deg, var(--wl-accent2), var(--wl-accent)) !important; }
#app .kl-menu-bottom { color: var(--wl-ink-soft) !important; }
`;
  }
  if (slug === 'idle-mine3d') {
    // 放置小矿：白标强调色 / 墨色 / 面板覆盖到 im-* token（三主题矿洞氛围仍由矿洞切换驱动）
    return `${vars}${filterRule}
html body { background: var(--wl-bg) !important; }
#app.game-root { color-scheme: ${rt.mode}; color: var(--wl-ink) !important; --im-ink: var(--wl-ink) !important; --im-ink-soft: var(--wl-ink-soft) !important; --im-line: var(--wl-line) !important; --im-accent: var(--wl-accent) !important; --im-accent2: var(--wl-accent2) !important; --im-accent-soft: var(--wl-accent-soft) !important; --im-panel: var(--wl-surface-glass) !important; --im-panel-deep: var(--wl-surface-glass-deep) !important; }
#app .im-btn-primary, #app .im-btn-start { background: linear-gradient(180deg, var(--wl-accent-top), var(--wl-accent-strong)) !important; color: var(--wl-accent-ink) !important; border-color: var(--wl-accent-top) !important; box-shadow: 0 10px 28px var(--wl-accent-soft), inset 0 1px 0 rgba(255, 255, 255, 0.45) !important; }
#app .im-brand-title, #app .im-ore-count, #app .im-res-title, #app .im-offline-amount { background: none !important; color: var(--wl-ink) !important; -webkit-text-fill-color: var(--wl-ink) !important; filter: none !important; text-shadow: 0 3px 18px var(--wl-accent-soft) !important; }
#app .im-brand-kicker, #app .im-res-kicker, #app .im-ore-rate, #app .im-depth-val, #app .im-up-lv { color: var(--wl-accent) !important; }
#app .im-mode-card[data-active='true'], #app .im-theme-card[data-active='true'], #app .im-up[data-affordable='true'] { border-color: var(--wl-accent) !important; background: linear-gradient(135deg, var(--wl-surface-glass), var(--wl-surface-glass-deep)) !important; }
#app .im-seg-btn[data-active='true'], #app .im-switch[data-on='true'], #app .im-pill, #app .im-res-new { background: linear-gradient(180deg, var(--wl-accent-top), var(--wl-accent-strong)) !important; color: var(--wl-accent-ink) !important; box-shadow: none !important; }
#app .im-progress-fill { background: linear-gradient(90deg, var(--wl-accent2), var(--wl-accent)) !important; }
#app .im-modal-card, #app .im-result-card { background: linear-gradient(180deg, var(--wl-surface), var(--wl-surface-deep)) !important; border-color: var(--wl-line) !important; color: var(--wl-ink) !important; }
#app .im-record-v, #app .im-modal-title, #app .im-res-v { color: var(--wl-ink) !important; }
#app .im-menu-note, #app .im-tap-hint { color: var(--wl-ink-soft) !important; }
#app .im-badge-pause, #app .im-offline-icon { background: linear-gradient(145deg, var(--wl-accent-top), var(--wl-accent-strong)) !important; }
#app .im-check[data-active='true'] { border-color: var(--wl-accent) !important; background: var(--wl-accent) !important; }
`;
  }
  if (slug === 'hidden3d') {
    // 找物房间：白标强调色 / 墨色 / 面板覆盖到 hd-* token（三主题房间氛围仍由场景切换驱动）
    return `${vars}${filterRule}
html body { background: var(--wl-bg) !important; }
#app.game-root { color-scheme: ${rt.mode}; color: var(--wl-ink) !important; --hd-ink: var(--wl-ink) !important; --hd-ink-soft: var(--wl-ink-soft) !important; --hd-line: var(--wl-line) !important; --hd-accent: var(--wl-accent) !important; --hd-accent2: var(--wl-accent2) !important; --hd-panel: var(--wl-surface-glass) !important; --hd-panel-deep: var(--wl-surface-glass-deep) !important; }
#app .hd-btn-primary, #app .hd-btn-start { background: linear-gradient(180deg, var(--wl-accent-top), var(--wl-accent-strong)) !important; color: var(--wl-accent-ink) !important; border-color: var(--wl-accent-top) !important; box-shadow: 0 10px 28px var(--wl-accent-soft), inset 0 1px 0 rgba(255, 255, 255, 0.45) !important; }
#app .hd-brand-title, #app .hd-hud-score, #app .hd-score-val { background: none !important; color: var(--wl-ink) !important; -webkit-text-fill-color: var(--wl-ink) !important; filter: none !important; text-shadow: 0 3px 18px var(--wl-accent-soft) !important; }
#app .hd-brand-kicker, #app .hd-record-v, #app .hd-timer-val, #app .hd-res-v { color: var(--wl-accent) !important; }
#app .hd-scene-card[data-active='true'], #app .hd-mode-pill[data-active='true'], #app .hd-chip[data-found='true'] { border-color: var(--wl-accent) !important; }
#app .hd-mode-pill[data-active='true'], #app .hd-switch[data-on='true'], #app .hd-tool-btn[data-on='true'] { background: linear-gradient(180deg, var(--wl-accent-top), var(--wl-accent-strong)) !important; color: var(--wl-accent-ink) !important; box-shadow: none !important; }
#app .hd-progress-fill { background: linear-gradient(90deg, var(--wl-accent2), var(--wl-accent)) !important; }
#app .hd-modal-card, #app .hd-result-card, #app .hd-pause-card { background: linear-gradient(180deg, var(--wl-surface), var(--wl-surface-deep)) !important; border-color: var(--wl-line) !important; color: var(--wl-ink) !important; }
#app .hd-modal-title, #app .hd-res-title, #app .hd-pause-card h2 { color: var(--wl-ink) !important; }
#app .hd-menu-note, #app .hd-modal-sub, #app .hd-res-kicker { color: var(--wl-ink-soft) !important; }
#app .hd-badge-pause { background: linear-gradient(145deg, var(--wl-accent-top), var(--wl-accent-strong)) !important; }
`;
  }
  if (slug === 'rogue3d') {
    // 迷你肉鸽：白标强调色 / 墨色 / 面板覆盖到 rg-* token
    return `${vars}${filterRule}
html body { background: var(--wl-bg) !important; }
#app.game-root { color-scheme: ${rt.mode}; color: var(--wl-ink) !important; --rg-ink: var(--wl-ink) !important; --rg-ink-soft: var(--wl-ink-soft) !important; --rg-ink-dim: var(--wl-ink-soft) !important; --rg-line: var(--wl-line) !important; --rg-amber: var(--wl-accent) !important; --rg-cyan: var(--wl-accent2) !important; --rg-panel: var(--wl-surface-glass) !important; --rg-panel-deep: var(--wl-surface-glass-deep) !important; }
#app .rg-btn-primary, #app .rg-btn-start, #app .rg-portal-btn { background: linear-gradient(180deg, var(--wl-accent-top), var(--wl-accent-strong)) !important; color: var(--wl-accent-ink) !important; border-color: var(--wl-accent-top) !important; }
#app .rg-brand-text h1, #app .rg-brand-en, #app .rg-score-box b { color: var(--wl-ink) !important; -webkit-text-fill-color: var(--wl-ink) !important; background: none !important; }
#app .rg-brand-tag, #app .rg-ver, #app .rg-score-label, #app .rg-skill-cd { color: var(--wl-accent) !important; }
#app .rg-pick.is-sel, #app .rg-bless-card.has-build, #app .rg-auto-chip.is-on { border-color: var(--wl-accent) !important; }
#app .rg-pick.is-sel .rg-pick-ico, #app .rg-auto-chip.is-on { background: linear-gradient(180deg, var(--wl-accent-top), var(--wl-accent-strong)) !important; color: var(--wl-accent-ink) !important; }
#app .rg-hpbar > i, #app .rg-ebar-track b { background: linear-gradient(90deg, var(--wl-accent2), var(--wl-accent)) !important; }
#app .rg-menu-card, #app .rg-modal-card, #app .rg-result-card, #app .rg-hud-top, #app .rg-dpad, #app .rg-skills { background: linear-gradient(180deg, var(--wl-surface), var(--wl-surface-deep)) !important; border-color: var(--wl-line) !important; color: var(--wl-ink) !important; }
#app .rg-modal-title, #app .rg-res-title, #app .rg-bless-title { color: var(--wl-ink) !important; }
#app .rg-modal-sub, #app .rg-footnote, #app .rg-section-label { color: var(--wl-ink-soft) !important; }
`;
  }
  if (slug === 'hop-platform' || slug === 'sokoban3d' || slug === 'cube-turn') {
    // 高空跳台 / 立体推箱 / 方块转面：共用 hop-* 玻璃底座；模板 cssVars 已按各自真实 :root token 注入
    const ctVars = slug === 'cube-turn'
      ? `\n#app.game-root, #app.game-root[data-theme='gold'], #app.game-root[data-theme='wood'], #app.game-root[data-theme='crystal'] { --ct-accent: var(--wl-accent) !important; --ct-accent2: var(--wl-accent-strong) !important; --ct-accent-ink: var(--wl-accent-ink) !important; --ct-glow: var(--wl-accent) !important; }`
      : '';
    return `${vars}${filterRule}
html body { color-scheme: ${rt.mode}; background: var(--wl-bg) !important; }
#app.game-root { background: var(--wl-bg) !important; color: var(--wl-ink) !important; }${ctVars}
#app .hop-title { color: var(--wl-ink) !important; text-shadow: 0 2px 0 rgba(0, 0, 0, 0.22), 0 0 26px var(--wl-accent-soft) !important; }
#app .hop-kicker { color: var(--wl-accent) !important; }
#app .hop-tagline { color: var(--wl-ink-soft) !important; }
#app .hop-primary-btn { background: linear-gradient(180deg, var(--wl-accent-top), var(--wl-accent-strong)) !important; color: var(--wl-accent-ink) !important; border-color: var(--wl-accent-top) !important; box-shadow: 0 8px 22px var(--wl-accent-soft), inset 0 1px 0 rgba(255, 255, 255, 0.35) !important; }
#app .hop-mode-go { background: linear-gradient(135deg, var(--wl-accent), var(--wl-accent-strong)) !important; color: var(--wl-accent-ink) !important; box-shadow: 0 6px 14px var(--wl-accent-soft) !important; }
#app .hop-mode-card { background: var(--wl-surface-glass-deep) !important; border-color: var(--wl-line) !important; color: var(--wl-ink) !important; }
#app .hop-mode-tx b { color: var(--wl-ink) !important; }
#app .hop-mode-tx small { color: var(--wl-ink-soft) !important; }
`;
  }
  if (slug === 'diorama') {
    return `${vars}${filterRule}
html body { color-scheme: ${rt.mode}; background: var(--wl-bg) !important; }
#app.game-root { background: var(--wl-bg) !important; color: var(--wl-ink) !important; }
#app .dio-btn--primary { background: linear-gradient(135deg, var(--wl-accent-top), var(--wl-accent-strong)) !important; color: var(--wl-accent-ink) !important; box-shadow: 0 10px 22px var(--wl-accent-soft) !important; }
#app .dio-btn--ghost { background: var(--wl-surface-glass) !important; color: var(--wl-ink) !important; border-color: var(--wl-line) !important; }
#app .dio-card { background: linear-gradient(140deg, var(--wl-surface), var(--wl-surface-deep)) !important; color: var(--wl-ink) !important; border-color: var(--wl-line) !important; }
#app .dio-card--free { border-color: var(--wl-accent) !important; }
#app .dio-title, #app .dio-title__name { color: var(--wl-ink) !important; }
#app .dio-title__sub { color: var(--wl-accent) !important; }
`;
  }
  if (slug === 'bowling') {
    return `${vars}${filterRule}
html body { background: var(--wl-bg) !important; }
#app.game-root { color-scheme: ${rt.mode}; background: var(--wl-bg) !important; color: var(--wl-ink) !important; --bl-ink: var(--wl-ink) !important; --bl-ink-dim: var(--wl-ink-soft) !important; --bl-amber: var(--wl-accent) !important; --bl-coral: var(--wl-accent2) !important; --bl-mint: var(--wl-accent2) !important; --bl-ice: var(--wl-accent) !important; --bl-card: var(--wl-surface-glass) !important; --bl-card-line: var(--wl-line) !important; }
#app .bl-btn--primary { background: linear-gradient(180deg, var(--wl-accent-top), var(--wl-accent-strong)) !important; color: var(--wl-accent-ink) !important; box-shadow: 0 6px 18px var(--wl-accent-soft), inset 0 -2px 0 rgba(0, 0, 0, 0.22) !important; }
#app .bl-mode--amber { --acc: var(--wl-accent) !important; }
#app .bl-mode--coral, #app .bl-mode--mint { --acc: var(--wl-accent2) !important; }
#app .bl-brand-kicker, #app .bl-brand__kicker { color: var(--wl-accent) !important; }
#app .bl-brand-title, #app .bl-brand__title { color: var(--wl-ink) !important; }
`;
  }
  if (slug === 'escape-room') {
    return `${vars}${filterRule}
html body { background: var(--wl-bg) !important; }
#app { color-scheme: ${rt.mode}; background: var(--wl-bg) !important; color: var(--wl-ink) !important; }
#app .er-btn-primary { background: linear-gradient(135deg, var(--wl-accent-top) 0%, var(--wl-accent) 45%, var(--wl-accent-strong) 100%) !important; color: var(--wl-accent-ink) !important; border-color: var(--wl-accent-top) !important; text-shadow: none !important; box-shadow: 0 8px 26px var(--wl-accent-soft), inset 0 1px 0 rgba(255, 255, 255, 0.45) !important; }
#app .er-mode-card { background: var(--wl-surface-glass) !important; border-color: var(--wl-line) !important; }
#app .er-brand-title { color: var(--wl-ink) !important; }
#app .er-brand-kicker { color: var(--wl-accent) !important; }
`;
  }
  if (slug === 'td3d') {
    return `${vars}${filterRule}
html body { background: var(--wl-bg) !important; }
#app.game-root { color-scheme: ${rt.mode}; background: var(--wl-bg) !important; color: var(--wl-ink) !important; }
#app .td-brand-title { color: var(--wl-ink) !important; text-shadow: 0 2px 0 rgba(0, 0, 0, 0.28), 0 8px 24px rgba(0, 0, 0, 0.4), 0 0 34px var(--wl-accent-soft) !important; }
#app .td-brand-kicker { color: var(--wl-accent) !important; }
#app .td-mode-card { background: linear-gradient(120deg, var(--wl-surface-glass-deep), var(--wl-surface-glass)) !important; border-color: var(--wl-line) !important; color: var(--wl-ink) !important; }
#app .td-mode-card.td-mode-campaign { border-color: var(--wl-accent) !important; background: linear-gradient(120deg, var(--wl-accent-soft), var(--wl-surface-glass)) !important; }
#app .td-chip.is-on, #app .td-wave-send { background: linear-gradient(135deg, var(--wl-accent), var(--wl-accent-strong)) !important; color: var(--wl-accent-ink) !important; }
`;
  }
  if (slug === 'pool3d') {
    return `${vars}${filterRule}
html body { background: var(--wl-bg) !important; }
#app.game-root { color-scheme: ${rt.mode}; background: var(--wl-bg) !important; color: var(--wl-ink) !important; }
#app .pool-menu.pool-theme-classic, #app .pool-menu.pool-theme-neon, #app .pool-menu.pool-theme-royal, #app .pool-hud.pool-theme-classic, #app .pool-hud.pool-theme-neon, #app .pool-hud.pool-theme-royal { --pool-accent: var(--wl-accent) !important; --pool-accent-2: var(--wl-accent-strong) !important; --pool-accent-ink: var(--wl-accent-ink) !important; --pool-glow: var(--wl-accent-soft) !important; --pool-tint: var(--wl-accent-soft) !important; --pool-glass: var(--wl-surface-glass) !important; --pool-glass-strong: var(--wl-surface-glass-deep) !important; }
#app .pool-cta:not(.pool-cta-soft) { background: linear-gradient(135deg, var(--wl-accent) 0%, var(--wl-accent-strong) 100%) !important; color: var(--wl-accent-ink) !important; box-shadow: 0 16px 34px -12px var(--wl-accent-soft), inset 0 1px 0 rgba(255, 255, 255, 0.5), inset 0 -2px 0 rgba(0, 0, 0, 0.18) !important; }
#app .pool-cta:not(.pool-cta-soft) .pool-cta-sub { color: var(--wl-accent-ink) !important; }
`;
  }
  if (slug === 'golf3d') {
    return `${vars}${filterRule}
html body { background: var(--wl-bg) !important; }
#app.game-root, #app.game-root[data-theme] { color-scheme: ${rt.mode}; background: var(--wl-bg) !important; color: var(--wl-ink) !important; --golf-accent: var(--wl-accent) !important; --golf-accent-2: var(--wl-accent-strong) !important; --golf-accent-ink: var(--wl-accent-ink) !important; --golf-glow: var(--wl-accent-soft) !important; --golf-tint: var(--wl-accent-soft) !important; --golf-glass: var(--wl-surface-glass) !important; --golf-glass-strong: var(--wl-surface-glass-deep) !important; }
#app .golf-cta-primary { background: linear-gradient(135deg, var(--wl-accent-top) 0%, var(--wl-accent) 48%, var(--wl-accent-strong) 100%) !important; color: var(--wl-accent-ink) !important; box-shadow: 0 12px 30px rgba(0, 0, 0, 0.35), 0 0 26px var(--wl-accent-soft) !important; }
#app .golf-cta-primary .golf-cta-ico { color: var(--wl-accent-ink) !important; }
`;
  }
  return `${vars}${filterRule}
html body { color-scheme: ${rt.mode}; background: var(--wl-bg) !important; }
.lr-btn--primary { background: linear-gradient(135deg, var(--wl-accent-top) 0%, var(--wl-accent) 42%, var(--wl-pop) 100%) !important; color: var(--wl-accent-ink) !important; box-shadow: 0 10px 28px var(--wl-accent-soft), 0 4px 18px var(--wl-pop-soft), inset 0 1px 0 rgba(255, 255, 255, 0.55) !important; }
.lr-btn--ghost { background: var(--wl-surface) !important; color: var(--wl-ink) !important; border-color: var(--wl-line) !important; }
.lr-seg__btn.is-on { background: linear-gradient(135deg, var(--wl-accent), var(--wl-pop)) !important; color: var(--wl-accent-ink) !important; border-color: transparent !important; box-shadow: 0 4px 16px var(--wl-accent-soft) !important; }
.lr-menu__title { color: var(--wl-ink) !important; text-shadow: 0 2px 24px var(--wl-accent-soft) !important; }
.lr-menu__sub { color: var(--wl-accent) !important; }
.lr-menu__hero::before { opacity: 0.55; }
.lr-sheet__panel { background: var(--wl-surface) !important; border-color: var(--wl-line) !important; color: var(--wl-ink) !important; }
.lr-panel { background: var(--wl-surface) !important; border-color: var(--wl-line) !important; color: var(--wl-ink) !important; }
`;
}

/** 完整白标样式表（运行时注入到 <style id="g3d-whitelabel">；导出也会写入 index.html）。 */
export function buildWhitelabelCss(slug: TemplateSlug, config: GameConfig): string {
  const rt = resolveTheme(slug, config);
  return `/* 3d-game-generator · whitelabel skin (${slug} · ${config.theme} · ${config.stylePack} · ${config.accent}) */\n${skinRules(slug, rt)}\n`;
}

/** 品牌文案覆盖：运行时 i18n 拦截这几个 key；非品牌 key 返回 null。 */
export function brandTextFor(slug: TemplateSlug, config: GameConfig, key: string): string | null {
  const t = getTemplate(slug);
  if (!t) return null;
  const c = config;
  if (key === t.brandKeys.title && c.brand.name) return c.brand.name;
  if (key === t.brandKeys.subtitle && c.brand.subtitle) return c.brand.subtitle;
  return null;
}

export function escapeHtml(text: string): string {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function seoTitle(slug: TemplateSlug, config: GameConfig): string {
  const t = getTemplate(slug)!;
  return `${config.brand.name} · ${config.brand.subtitle}`;
}

export function seoDescription(slug: TemplateSlug, config: GameConfig): string {
  const t = getTemplate(slug)!;
  return `${config.brand.name}（${config.brand.subtitle}）— ${t.description.split('：')[0]}。由 3d-game-generator Studio 生成，支持全屏与离线安装。`;
}

/**
 * 重写 index.html：<title> / description / theme-color / apple 标题 / 启动屏品牌 / generator。
 * 不触碰入口 script 与资源引用；单文件导出在此基础上另行内联。
 */
export function rewriteIndexHtml(html: string, config: GameConfig, opts: { version: string }): string {
  const template = getTemplate(config.template)!;
  const rt = resolveTheme(config.template, config);
  const title = escapeHtml(seoTitle(config.template, config));
  const desc = escapeHtml(seoDescription(config.template, config));
  let out = html;
  out = out.replace(/<title>[^<]*<\/title>/i, () => `<title>${title}</title>`);
  const meta = (name: string, content: string): void => {
    const re = new RegExp(`<meta\\s+name="${name}"\\s+content="[^"]*"\\s*/?>`, 'i');
    if (re.test(out)) out = out.replace(re, () => `<meta name="${name}" content="${content}" />`);
    else out = out.replace(/<\/head>/i, () => `  <meta name="${name}" content="${content}" />\n  </head>`);
  };
  meta('description', desc);
  meta('theme-color', rt.v.bg);
  meta('apple-mobile-web-app-title', escapeHtml(config.brand.name));
  meta('application-name', escapeHtml(config.brand.name));
  // 启动屏品牌文案
  out = out.replace(/(<div\b[^>]*\bclass="boot-brand"[^>]*>)[\s\S]*?(<\/div>)/i, (_m, a: string, b: string) => `${a}${escapeHtml(config.brand.name)}${b}`);
  out = out.replace(/(<div\b[^>]*\bclass="boot-sub"[^>]*>)[\s\S]*?(<\/div>)/i, (_m, a: string, b: string) => `${a}${escapeHtml(config.brand.subtitle)}${b}`);
  // canvas aria-label 跟随品牌名
  out = out.replace(/(<canvas\b[^>]*\baria-label=")[^"]*(")/i, (_m, a: string, b: string) => `${a}${escapeHtml(`${config.brand.name} 3D 画面`)}${b}`);
  // generator 标记
  const gen = `<meta name="generator" content="${GENERATOR_NAME} ${opts.version} · template ${template.slug} · digest ${configDigest(config)}" />`;
  if (/<meta\s+name="generator"[^>]*>/i.test(out)) out = out.replace(/<meta\s+name="generator"[^>]*>/i, () => gen);
  else out = out.replace(/<\/head>/i, () => `    ${gen}\n  </head>`);
  return out;
}

/** 重写 manifest.webmanifest 对象（name / short_name / description / 配色）。 */
export function rewriteManifest(manifest: Record<string, unknown>, config: GameConfig): Record<string, unknown> {
  const rt = resolveTheme(config.template, config);
  const name = `${config.brand.name} · ${config.brand.subtitle}`.trim();
  const shortName = Array.from(config.brand.name).slice(0, 12).join('');
  const next: Record<string, unknown> = {
    ...manifest,
    name,
    short_name: shortName,
    description: seoDescription(config.template, config),
    theme_color: rt.v.bg,
    background_color: rt.v.bg,
    lang: 'zh-CN',
  };
  return next;
}

/** 运行时配置脚本（导出包里的 game-config.js）。 */
export function buildGameConfigJs(config: GameConfig): string {
  const json = JSON.stringify(config).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `/* 3d-game-generator Studio · 白标运行时配置（可直接编辑后重新部署） */\nwindow.__GAME_CONFIG__ = ${json};\n`;
}

export interface LicenseMeta {
  version: string;
  exportedAt?: string;
}

export function buildLicensesJson(config: GameConfig, meta: LicenseMeta): Record<string, unknown> {
  const t = getTemplate(config.template)!;
  const options = t.options.map((o) => describeOption(t.slug, o.key, config.options[o.key] ?? o.default, 'zh'));
  return {
    generator: { name: GENERATOR_NAME, version: meta.version, ...(meta.exportedAt ? { exportedAt: meta.exportedAt } : {}) },
    template: { slug: t.slug, name: t.name, nameEn: t.nameEn, templateVersion: meta.version },
    brand: { ...config.brand },
    look: { theme: config.theme, stylePack: config.stylePack, accent: config.accent },
    options,
    digest: configDigest(config),
    code: { license: t.license.code, note: '本项目代码以 MIT 许可发布，见随包 LICENSE。' },
    thirdParty: [
      { name: 'three.js', license: 'MIT', note: 'WebGL 渲染依赖，见随包 THIRD_PARTY_NOTICES.md。' },
      { name: 'vite / typescript / vitest', license: 'MIT', note: '仅构建与测试期使用，不随成品分发。' },
    ],
    assets: {
      license: '原创资产 · MIT / CC0 意图（详见 docs/assets-ledger.csv 与 assets.manifest.json）',
      note: t.license.assets,
    },
    selectedAssets: {
      ...(config.assets ?? {}),
      note: 'Studio 自选的素材库素材（bgm / icon / splash / intro / outro / transition / themeTexture / model）来自 SpecForge 素材库；AI 生成素材对外 CC BY 4.0（署名 SpecForge Contributors，见 assetforge/ATTRIBUTION.md）。',
    },
    localModels: t.license.models.map((line) => ({ model: line })),
    policy: '仅使用可免费商用、输出无限制的本地模型（Apache-2.0 / MIT 等宽松许可）；禁用 FLUX dev / FLUX.2 klein 9B / Qwen-Image-2.1 等非商用或研究许可模型。',
  };
}

export function buildLicensesHtml(config: GameConfig, meta: LicenseMeta): string {
  const t = getTemplate(config.template)!;
  const data = buildLicensesJson(config, meta);
  const li = (items: readonly string[]): string => items.map((s) => `<li>${escapeHtml(s)}</li>`).join('');
  const options = (data.options as string[]).map((s) => `<li>${escapeHtml(s)}</li>`).join('');
  const models = t.license.models.map((s) => `<li>${escapeHtml(s)}</li>`).join('');
  const selectedEntries = Object.entries(config.assets ?? {}).filter(([, v]) => typeof v === 'string' && v);
  const selectedHtml = selectedEntries.length
    ? `<h2>素材库自选素材</h2><ul>${selectedEntries.map(([k, v]) => `<li>${escapeHtml(k)} · <code>${escapeHtml(String(v))}</code></li>`).join('')}</ul><p>以上素材来自 SpecForge 素材库；AI 生成素材对外 CC BY 4.0（署名 SpecForge Contributors），程序化原创素材为 CC0 1.0，详见仓库 <code>assetforge/ATTRIBUTION.md</code>。</p>`
    : '';
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(config.brand.name)} · 许可与来源</title>
<style>
  :root { color-scheme: dark; }
  body { margin: 0; background: #0c1020; color: #eef2ff; font: 15px/1.75 'PingFang SC', 'Microsoft YaHei UI', system-ui, sans-serif; }
  main { max-width: 720px; margin: 0 auto; padding: 36px 22px 72px; }
  h1 { font-size: 26px; margin: 0 0 6px; }
  h2 { font-size: 17px; margin: 28px 0 8px; color: #9fd8ff; }
  p, li { color: #c9d2ea; }
  ul { padding-left: 20px; margin: 6px 0; }
  code { background: rgba(255,255,255,.08); border-radius: 6px; padding: 1px 6px; }
  .card { background: rgba(255,255,255,.05); border: 1px solid rgba(255,255,255,.12); border-radius: 16px; padding: 16px 18px; margin-top: 14px; }
  a { color: #8fd3ff; }
</style>
</head>
<body>
<main>
  <h1>${escapeHtml(config.brand.name)} · 许可与来源</h1>
  <p>${escapeHtml(seoDescription(config.template, config))}</p>
  <div class="card">
    <p><strong>模板：</strong>${escapeHtml(t.name)}（${escapeHtml(t.nameEn)}）· slug <code>${escapeHtml(t.slug)}</code></p>
    <p><strong>外观：</strong>主题 <code>${escapeHtml(config.theme)}</code> · 调色 <code>${escapeHtml(config.stylePack)}</code> · 主色 <code>${escapeHtml(config.accent)}</code></p>
    <p><strong>生成器：</strong>${escapeHtml(GENERATOR_NAME)} ${escapeHtml(meta.version)}${meta.exportedAt ? ` · ${escapeHtml(meta.exportedAt)}` : ''} · 配置指纹 <code>${configDigest(config)}</code></p>
  </div>
  <h2>玩法参数</h2>
  <ul>${options}</ul>
  <h2>代码许可</h2>
  <p>${escapeHtml(t.license.code)}：本项目代码以 MIT 许可发布，可免费商用、修改与再分发；完整条款见随包 <code>LICENSE</code>。</p>
  <h2>原创资产</h2>
  <p>${escapeHtml(t.license.assets)}</p>
  <p>资产台账与许可登记见仓库 <code>docs/assets-ledger.csv</code> 与各模板 <code>assets.manifest.json</code>。</p>
  ${selectedHtml}
  <h2>本地生成模型（仅可免费商用、输出无限制的宽松许可）</h2>
  <ul>${models}</ul>
  <p>${escapeHtml('仅使用 Apache-2.0 等宽松许可模型；未使用 FLUX dev、FLUX.2 klein 9B、Qwen-Image-2.1 等非商用 / 研究许可模型。')}</p>
  <h2>第三方组件</h2>
  <ul>${li((data.thirdParty as { name: string; license: string; note: string }[]).map((p) => `${p.name} · ${p.license} · ${p.note}`))}</ul>
  <p>详见随包 <code>THIRD_PARTY_NOTICES.md</code>。</p>
</main>
</body>
</html>
`;
}

export function buildReadmeTxt(config: GameConfig, meta: LicenseMeta, form: 'pwa' | 'static'): string {
  const t = getTemplate(config.template)!;
  const lines = [
    `${config.brand.name}（${config.brand.subtitle}）`,
    `模板：${t.name}（${t.nameEn}）· 形态：${form === 'pwa' ? 'PWA 安装套件' : '静态站点包'}`,
    `由 3d-game-generator Studio ${meta.version} 生成${meta.exportedAt ? ` · ${meta.exportedAt}` : ''} · 配置指纹 ${configDigest(config)}`,
    '',
    '本地试跑：在本目录执行 `python -m http.server 8080`，浏览器打开 http://localhost:8080/',
    form === 'pwa'
      ? 'PWA：Service Worker 需 HTTPS 或 localhost；首次打开后可「添加到主屏幕」，离线也能启动。'
      : '静态站点：无 Service Worker，可上传任意静态托管 / CDN；离线安装请改用 PWA 套件。',
    '全屏与手感：打开后点「全屏」按钮或添加到主屏幕，即与原生 App 一致。',
    '',
    '许可：代码 MIT（见 LICENSE）；第三方见 THIRD_PARTY_NOTICES.md；许可与来源摘要见 licenses.html。',
  ];
  return `${lines.join('\n')}\n`;
}

/** 颜色工具重导出给 Studio 的色板 / 对比度提示用。 */
export const colorUtils = { deriveAccent, hexToRgb, mixHex, normalizeHex, rgba };
export type { TemplateManifest };