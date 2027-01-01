import { describe, expect, it } from 'vitest';
import { THEME_KEYS as RENDER_THEME_KEYS, UI_THEMES, STYLE_PACK_KEYS as RENDER_STYLE_KEYS } from '../../render/src/looks.js';
import {
  buildGameConfigJs,
  buildLicensesHtml,
  buildLicensesJson,
  buildSingleHtmlFromBundle,
  buildThemeVars,
  buildWhitelabelCss,
  buildZip,
  buildZipExport,
  brandTextFor,
  configDigest,
  contrastRatio,
  createDefaultConfig,
  decodeConfigHash,
  deriveAccent,
  encodeConfigHash,
  escapeHtml,
  exportFileBase,
  getTemplate,
  listTemplates,
  normalizeConfig,
  normalizeHex,
  parseConfigJson,
  parseRuntimeConfig,
  planZipFiles,
  injectIntroLayer,
  injectOutroLayer,
  injectTransitionLayer,
  injectThemeLayer,
  injectModelBadge,
  injectOverlayBridge,
  injectAppearanceLayers,
  STUDIO_SELECTED_INTRO_PATH,
  STUDIO_SELECTED_OUTRO_PATH,
  STUDIO_SELECTED_TRANSITION_PATH,
  STUDIO_SELECTED_THEME_TEXTURE_PATH,
  STUDIO_SELECTED_MODEL_PREVIEW_PATH,
  STUDIO_SELECTED_MODEL_PATH,
  rewriteIndexHtml,
  rewriteManifest,
  serializeConfig,
  sizeTier,
  TEMPLATES,
  THEME_KEYS,
  STUDIO_STYLE_PACKS,
  STUDIO_THEMES,
  STYLE_PACK_KEYS,
  validateConfig,
  EXPORT_LIMITS,
  type TemplateBundle,
} from '../src/index.js';

const text = (s: string): Uint8Array => new TextEncoder().encode(s);
const decode = (b: Uint8Array): string => new TextDecoder().decode(b);

describe('theme parity with @games3d/render looks', () => {
  it('theme keys & tokens match render UI_THEMES field by field', () => {
    expect([...THEME_KEYS]).toEqual([...RENDER_THEME_KEYS]);
    expect([...STYLE_PACK_KEYS]).toEqual([...RENDER_STYLE_KEYS]);
    for (const key of THEME_KEYS) {
      const a = STUDIO_THEMES[key];
      const b = UI_THEMES[key];
      for (const field of ['mode', 'bg', 'surface', 'ink', 'inkSoft', 'accent', 'accentInk', 'highlight', 'line'] as const) {
        expect(a[field], `${key}.${field}`).toBe(b[field]);
      }
    }
  });

  it('style packs expose 4 canvas filters and natural is a no-op', () => {
    expect(STYLE_PACK_KEYS).toHaveLength(4);
    expect(STUDIO_STYLE_PACKS.natural.canvasFilter).toBe('none');
    for (const k of ['neon', 'dusk', 'film'] as const) expect(STUDIO_STYLE_PACKS[k].canvasFilter.length).toBeGreaterThan(5);
  });
});

describe('template catalog', () => {
  it('lists all twenty flagships in order with 4–6 playable options each', () => {
    expect(listTemplates().map((t) => t.slug)).toEqual(['lane-runner', 'tilt-maze', 'whack3d', 'hoops', 'hop-platform', 'match3-3d', 'sokoban3d', 'diorama', 'cube-turn', 'bowling', 'escape-room', 'td3d', 'pool3d', 'golf3d', 'rhythm3d', 'room-decor', 'kart-lap', 'idle-mine3d', 'hidden3d', 'rogue3d']);
    for (const t of TEMPLATES) {
      expect(t.options.length, t.slug).toBeGreaterThanOrEqual(4);
      expect(t.options.length, t.slug).toBeLessThanOrEqual(6);
      const keys = t.options.map((o) => o.key);
      expect(new Set(keys).size).toBe(keys.length);
      for (const o of t.options) {
        if (o.kind === 'choice') {
          expect(o.options.length).toBeGreaterThanOrEqual(2);
          expect(o.options.some((c) => c.value === o.default), `${t.slug}.${o.key} default`).toBe(true);
        } else {
          expect(typeof o.default).toBe('boolean');
        }
      }
      expect(Object.keys(t.cssVars).length, `${t.slug} css map`).toBeGreaterThanOrEqual(5);
      expect(t.iconPath).toContain(`./games/${t.slug}/`);
      expect(t.license.code).toBe('MIT');
      // 其余旗舰含 ComfyUI 生成贴图（模型需 Apache-2.0 等可商用许可）；bowling 全原创程序化 + Blender（零生成式模型，CC0-1.0）
      if (t.slug === 'bowling') expect(`${t.license.models.join(' ')} ${t.license.assets}`).toContain('CC0-1.0');
      else expect(t.license.models.join(' ')).toContain('Apache-2.0');
    }
  });

  it('rhythm3d template exposes rhythm modes and native option defaults (speed 2 / judge normal / lives 5 / haptics on)', () => {
    const t = getTemplate('rhythm3d');
    expect(t).toBeTruthy();
    expect(t!.name).toBe('立体音轨');
    expect(t!.category).toBe('arcade');
    expect(t!.modes.map((m) => m.id)).toEqual(['stage', 'daily', 'endless']);
    const byKey = Object.fromEntries(t!.options.map((o) => [o.key, o]));
    expect(Object.keys(byKey).sort()).toEqual(['haptics', 'judge', 'lives', 'speed']);
    expect((byKey.speed as { default: unknown }).default).toBe('2');
    expect((byKey.judge as { default: unknown }).default).toBe('normal');
    expect((byKey.lives as { default: unknown }).default).toBe('5');
    expect((byKey.haptics as { default: unknown }).default).toBe(true);
    expect(t!.debugHook).toBe('__rhythm3d');
    expect(t!.iconPath).toBe('./games/rhythm3d/icons/icon-192.png');
    expect(t!.shotPath).toBe('./shots/rhythm3d.png');
  });

  it('room-decor template exposes free/task/daily modes and native option defaults (mode free / starter on / haptics on / photoTilt on)', () => {
    const t = getTemplate('room-decor');
    expect(t).toBeTruthy();
    expect(t!.order).toBe(16);
    expect(t!.name).toBe('房间装扮');
    expect(t!.nameEn).toBe('Cozy Room');
    expect(t!.category).toBe('arcade');
    expect(t!.defaultTheme).toBe('cream');
    expect(t!.defaultStylePack).toBe('natural');
    expect(t!.modes.map((m) => m.id)).toEqual(['free', 'task', 'daily']);
    const byKey = Object.fromEntries(t!.options.map((o) => [o.key, o]));
    expect(Object.keys(byKey).sort()).toEqual(['haptics', 'mode', 'photoTilt', 'starter']);
    expect((byKey.mode as { default: unknown }).default).toBe('free');
    expect((byKey.starter as { default: unknown }).default).toBe(true);
    expect((byKey.haptics as { default: unknown }).default).toBe(true);
    expect((byKey.photoTilt as { default: unknown }).default).toBe(true);
    expect(t!.debugHook).toBe('__roomDecor');
    expect(t!.iconPath).toBe('./games/room-decor/icons/icon-192.png');
    expect(t!.shotPath).toBe('./shots/room-decor.png');
  });

  it('kart-lap template exposes time/cup/daily modes and native option defaults (mode time / track coast / haptics on / assist on)', () => {
    const t = getTemplate('kart-lap');
    expect(t).toBeTruthy();
    expect(t!.order).toBe(17);
    expect(t!.name).toBe('迷你卡丁');
    expect(t!.nameEn).toBe('Kart Lap');
    expect(t!.category).toBe('sports');
    expect(t!.defaultTheme).toBe('midnight');
    expect(t!.defaultStylePack).toBe('natural');
    expect(t!.modes.map((m) => m.id)).toEqual(['time', 'cup', 'daily']);
    const byKey = Object.fromEntries(t!.options.map((o) => [o.key, o]));
    expect(Object.keys(byKey).sort()).toEqual(['assist', 'haptics', 'mode', 'track']);
    expect((byKey.mode as { default: unknown }).default).toBe('time');
    expect((byKey.track as { default: unknown }).default).toBe('coast');
    expect((byKey.haptics as { default: unknown }).default).toBe(true);
    expect((byKey.assist as { default: unknown }).default).toBe(true);
    expect(t!.debugHook).toBe('__kartLap');
    expect(t!.iconPath).toBe('./games/kart-lap/icons/icon-192.png');
    expect(t!.shotPath).toBe('./shots/kart-lap.png');
  });

  it('idle-mine3d template exposes mine/rush/daily modes and native option defaults (mode mine / theme crystal / haptics on / autoTap off)', () => {
    const t = getTemplate('idle-mine3d');
    expect(t).toBeTruthy();
    expect(t!.order).toBe(18);
    expect(t!.name).toBe('放置小矿');
    expect(t!.nameEn).toBe('Idle Mine 3D');
    expect(t!.category).toBe('arcade');
    expect(t!.defaultTheme).toBe('midnight');
    expect(t!.defaultStylePack).toBe('natural');
    expect(t!.modes.map((m) => m.id)).toEqual(['mine', 'rush', 'daily']);
    const byKey = Object.fromEntries(t!.options.map((o) => [o.key, o]));
    expect(Object.keys(byKey).sort()).toEqual(['autoTap', 'haptics', 'mode', 'theme']);
    expect((byKey.mode as { default: unknown }).default).toBe('mine');
    expect((byKey.theme as { default: unknown }).default).toBe('crystal');
    expect((byKey.haptics as { default: unknown }).default).toBe(true);
    expect((byKey.autoTap as { default: unknown }).default).toBe(false);
    expect(t!.debugHook).toBe('__idleMine3d');
    expect(t!.iconPath).toBe('./games/idle-mine3d/icons/icon-192.png');
    expect(t!.shotPath).toBe('./shots/idle-mine3d.png');
  });

  it('hidden3d template exposes timed/zen/daily modes and native option defaults (mode timed / scene attic / haptics on / autoFind off / magnifier off)', () => {
    const t = getTemplate('hidden3d');
    expect(t).toBeTruthy();
    expect(t!.order).toBe(19);
    expect(t!.name).toBe('找物房间');
    expect(t!.nameEn).toBe('Find It 3D');
    expect(t!.category).toBe('puzzle');
    expect(t!.defaultTheme).toBe('midnight');
    expect(t!.defaultStylePack).toBe('natural');
    expect(t!.modes.map((m) => m.id)).toEqual(['timed', 'zen', 'daily']);
    const byKey = Object.fromEntries(t!.options.map((o) => [o.key, o]));
    expect(Object.keys(byKey).sort()).toEqual(['autoFind', 'haptics', 'magnifier', 'mode', 'scene']);
    expect((byKey.mode as { default: unknown }).default).toBe('timed');
    expect((byKey.scene as { default: unknown }).default).toBe('attic');
    expect((byKey.haptics as { default: unknown }).default).toBe(true);
    expect((byKey.autoFind as { default: unknown }).default).toBe(false);
    expect((byKey.magnifier as { default: unknown }).default).toBe(false);
    expect(t!.debugHook).toBe('__hidden3d');
    expect(t!.iconPath).toBe('./games/hidden3d/icons/icon-192.png');
    expect(t!.shotPath).toBe('./shots/hidden3d.png');
  });
});

describe('color utilities', () => {
  it('normalizes hex forms', () => {
    expect(normalizeHex('#ABC')).toBe('#aabbcc');
    expect(normalizeHex('ffa63d')).toBe('#ffa63d');
    expect(normalizeHex('#12345')).toBeNull();
    expect(normalizeHex(42)).toBeNull();
  });

  it('computes WCAG contrast and fixes low-contrast accents on every theme', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0);
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5);
    for (const key of THEME_KEYS) {
      const t = STUDIO_THEMES[key];
      for (const raw of ['#ffa63d', '#38e8ff', '#e45886', '#12a37f', '#ffe066', '#1a1a1a']) {
        const a = deriveAccent(raw, t.bg, t.mode);
        expect(contrastRatio(a.base, t.bg), `${key} accent ${raw}`).toBeGreaterThanOrEqual(2.95);
        expect(contrastRatio(a.ink, a.strong), `${key} accentInk ${raw}`).toBeGreaterThanOrEqual(4.4);
      }
    }
  });
});

describe('config normalization / validation / share codec', () => {
  it('default config is valid and matches template defaults', () => {
    for (const t of TEMPLATES) {
      const cfg = createDefaultConfig(t.slug);
      const v = validateConfig(cfg);
      expect(v.ok, JSON.stringify(v.errors)).toBe(true);
      expect(cfg.brand).toEqual(t.defaultBrand);
      expect(cfg.theme).toBe(t.defaultTheme);
      expect(cfg.accent).toBe(t.accent);
    }
  });

  it('normalizes garbage fields back to defaults and clamps brand length', () => {
    const long = '星'.repeat(40);
    const cfg = normalizeConfig({
      template: 'hoops',
      brand: { name: `  ${long}\n `, subtitle: '副标题\u0001 测试 ' },
      theme: 'nope',
      stylePack: 'unknown',
      accent: 'not-a-color',
      options: { moving: false, classicSeconds: 999, streakLives: 'x', goldenEvery: 3, evil: true },
    });
    expect(Array.from(cfg.brand.name)).toHaveLength(20);
    expect(cfg.brand.subtitle).toBe('副标题 测试');
    expect(cfg.theme).toBe('noir');
    expect(cfg.accent).toBe('#ffa63d');
    expect(cfg.options).toEqual({ moving: false, classicSeconds: 60, streakLives: 3, goldenEvery: 3 });
    expect(validateConfig(cfg).ok).toBe(true);
  });

  it('validateConfig reports precise issues', () => {
    const bad = validateConfig({ schema: 1, template: 'hoops', brand: { name: '', subtitle: 1 }, theme: 'neon', stylePack: 'x', accent: 'red', options: { moving: 'yes' } });
    expect(bad.ok).toBe(false);
    const paths = bad.errors.map((e) => e.path);
    expect(paths).toContain('brand.name');
    expect(paths).toContain('theme');
    expect(paths).toContain('stylePack');
    expect(paths).toContain('accent');
    expect(paths).toContain('options.moving');
    expect(paths).toContain('options.classicSeconds');
    expect(validateConfig({ template: 'nope' }).errors[0]!.path).toBe('template');
  });

  it('share hash round-trips unicode brand + options and rejects tampering', () => {
    const cfg = createDefaultConfig('hoops');
    const custom = normalizeConfig({ ...cfg, brand: { name: '星际投篮 🏀', subtitle: '银河联赛 · 3 分球' }, theme: 'sakura', stylePack: 'film', accent: '#ff5fa2', options: { moving: false, classicSeconds: 30, streakLives: 5, goldenEvery: 0 } });
    const hash = encodeConfigHash(custom);
    expect(hash).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(hash.includes('=')).toBe(false);
    const back = decodeConfigHash(`#c=${hash}`);
    expect(back).not.toBeNull();
    expect(back!.brand).toEqual(custom.brand);
    expect(back!.theme).toBe('sakura');
    expect(back!.stylePack).toBe('film');
    expect(back!.options).toEqual(custom.options);
    expect(decodeConfigHash('!!!not-base64!!!')).toBeNull();
    expect(decodeConfigHash('#c=AAAA')).toBeNull();
  });

  it('serializes full JSON, parses back, and computes a stable digest + safe file base', () => {
    const cfg = createDefaultConfig('lane-runner');
    const json = serializeConfig(cfg, { version: '0.8.0', exportedAt: '2026-12-28T00:00:00.000Z' });
    const parsed = parseConfigJson(json);
    expect(parsed?.template).toBe('lane-runner');
    expect(JSON.parse(json).generator.version).toBe('0.8.0');
    expect(parseConfigJson('{oops')).toBeNull();
    expect(configDigest(cfg)).toMatch(/^[0-9a-f]{8}$/);
    expect(configDigest(cfg)).toBe(configDigest(normalizeConfig(cfg)));
    expect(exportFileBase(normalizeConfig({ ...cfg, brand: { name: '霓虹快跑 Neon Run', subtitle: 'x' } }))).toMatch(/^neon-run-[0-9a-f]{8}$/);
    expect(exportFileBase(cfg)).toMatch(/^lane-runner-[0-9a-f]{8}$/);
  });

  it('clean option values are kept only when declared by the template', () => {
    const cfg = normalizeConfig({ template: 'tilt-maze', options: { tiltPower: 1.3, timeAttackSec: 30, timeBonusSec: 9, campaignStart: 8, hazzz: 1 } });
    expect(cfg.options).toEqual({ tiltPower: 1.3, timeAttackSec: 30, timeBonusSec: 9, campaignStart: 8 });
    const bad = normalizeConfig({ template: 'tilt-maze', options: { tiltPower: 2.5 } });
    expect(bad.options.tiltPower).toBe(1);
  });

  it('1.2.0-β 素材库自选：GameConfig.assets 规范化 / 校验 / 分享链接 / 指纹', () => {
    const base = createDefaultConfig('match3-3d');
    expect(base.assets).toBeUndefined();
    const withBgm = normalizeConfig({ ...base, assets: { bgm: '3d:hoops:bgm-street-neon', intro: null, outro: 'bad id', hack: 'x' } });
    expect(withBgm.assets).toEqual({ bgm: '3d:hoops:bgm-street-neon', intro: null });
    // 非法类型 / 空对象被丢弃，旧配置无需迁移
    expect(normalizeConfig({ ...base, assets: 'nope' }).assets).toBeUndefined();
    expect(normalizeConfig({ ...base, assets: { bgm: '' } }).assets).toBeUndefined();
    expect(normalizeConfig({ ...base, assets: { bgm: null } }).assets).toEqual({ bgm: null });
    // 校验：合法 id 通过，非法 id / 非对象报错
    expect(validateConfig({ ...base, assets: { bgm: '3d:hoops:bgm-street-neon', intro: null } }).ok).toBe(true);
    const badId = validateConfig({ ...base, assets: { bgm: 'hoops:bgm' } });
    expect(badId.ok).toBe(false);
    expect(badId.errors[0]?.path).toBe('assets.bgm');
    expect(validateConfig({ ...base, assets: [] }).errors.some((e) => e.path === 'assets')).toBe(true);
    // 分享 hash 往返保留 assets；无 assets 的旧链接仍可解码
    const token = encodeConfigHash(withBgm);
    expect(decodeConfigHash(`#c=${token}`)?.assets).toEqual(withBgm.assets);
    const oldCfg = createDefaultConfig('match3-3d');
    const oldToken = encodeConfigHash(oldCfg);
    expect(decodeConfigHash(`#c=${oldToken}`)?.assets).toBeUndefined();
    // 指纹区分是否选配乐，序列化 JSON 保留 assets
    expect(configDigest(withBgm)).not.toBe(configDigest(base));
    expect(JSON.parse(serializeConfig(withBgm, { version: '1.2.0' })).assets).toEqual(withBgm.assets);
  });

  it('1.2.0-β/rc 素材库外观槽位：icon / splash / intro 规范化、校验、分享与指纹', () => {
    const base = createDefaultConfig('lane-runner');
    const full = normalizeConfig({
      ...base,
      assets: {
        bgm: '3d:hoops:bgm-street-neon',
        icon: '3d:bowling:icon-512',
        splash: '3d:cube-turn:splash-landscape',
        intro: '3d:diarama:intro',
        outro: null,
        bad: '3d:x:y',
      },
    });
    expect(full.assets).toEqual({
      bgm: '3d:hoops:bgm-street-neon',
      icon: '3d:bowling:icon-512',
      splash: '3d:cube-turn:splash-landscape',
      intro: '3d:diarama:intro',
      outro: null,
    });
    expect(validateConfig(full).ok).toBe(true);
    for (const key of ['icon', 'splash', 'intro'] as const) {
      const bad = validateConfig({ ...base, assets: { [key]: 'not-an-id' } });
      expect(bad.ok).toBe(false);
      expect(bad.errors.some((e) => e.path === `assets.${key}`)).toBe(true);
    }
    expect(decodeConfigHash(`#c=${encodeConfigHash(full)}`)?.assets).toEqual(full.assets);
    expect(configDigest(full)).not.toBe(configDigest(base));
    expect(configDigest({ ...full, assets: { ...full.assets, icon: '3d:hoops:icon-512' } })).not.toBe(configDigest(full));
  });
});

describe('whitelabel generators', () => {
  const hoops = normalizeConfig({ ...createDefaultConfig('hoops'), brand: { name: '神射街', subtitle: 'STREET ACE' }, theme: 'sakura', stylePack: 'film', accent: '#e45886' });

  it('builds app CSS vars + --wl tokens for every template', () => {
    for (const t of TEMPLATES) {
      const cfg = normalizeConfig(createDefaultConfig(t.slug));
      const vars = buildThemeVars(t.slug, cfg);
      for (const key of Object.keys(t.cssVars)) expect(vars[key], `${t.slug} ${key}`).toBeTruthy();
      expect(vars['--wl-bg']).toMatch(/^#[0-9a-f]{6}$/);
      expect(vars['--wl-accent-ink']).toMatch(/^#[0-9a-f]{6}$/);
    }
    const h = buildThemeVars('hoops', hoops);
    expect(h['--hp-bg']).toBe('#fff3f6');
    expect(h['--hp-card-line']).toBe('#f4d7e0');
  });

  it('emits whitelabel CSS with canvas filter + brand skin', () => {
    const css = buildWhitelabelCss('hoops', hoops);
    expect(css).toContain('canvas#gl');
    expect(css).toContain('sepia(0.26)');
    expect(css).toContain('.hp-btn--primary');
    expect(css).toContain('--wl-accent');
    expect(buildWhitelabelCss('hoops', normalizeConfig({ ...hoops, stylePack: 'natural' }))).toContain('filter: none !important');
    expect(buildWhitelabelCss('tilt-maze', createDefaultConfig('tilt-maze'))).toContain('.tm-btn--primary');
    expect(buildWhitelabelCss('lane-runner', createDefaultConfig('lane-runner'))).toContain('.lr-btn--primary');
    expect(buildWhitelabelCss('whack3d', createDefaultConfig('whack3d'))).toContain('.wh-btn--primary');
  });

  it('emits template :root token mappings and dedicated skin for every flagship', () => {
    for (const t of TEMPLATES) {
      const cfg = normalizeConfig({ ...createDefaultConfig(t.slug), accent: '#12a37f' });
      const css = buildWhitelabelCss(t.slug, cfg);
      for (const key of Object.keys(t.cssVars)) {
        expect(css, `${t.slug} root var ${key}`).toContain(`${key}:`);
      }
      expect(css, `${t.slug} canvas filter`).toContain('canvas#gl');
      expect(css, `${t.slug} brand primary`).toMatch(/(btn--primary|btn-primary|cta:not\(\.pool-cta-soft\)|golf-cta-primary|hop-primary-btn|cta|td-wave-send)/);
    }
    expect(buildWhitelabelCss('pool3d', createDefaultConfig('pool3d'))).toContain('.pool-menu.pool-theme-classic');
    expect(buildWhitelabelCss('golf3d', createDefaultConfig('golf3d'))).toContain('--golf-accent: var(--wl-accent)');
    expect(buildWhitelabelCss('bowling', createDefaultConfig('bowling'))).toContain('.bl-btn--primary');
    expect(buildWhitelabelCss('td3d', createDefaultConfig('td3d'))).toContain('.td-mode-card');
    expect(buildWhitelabelCss('diorama', createDefaultConfig('diorama'))).toContain('.dio-btn--primary');
    expect(buildWhitelabelCss('cube-turn', createDefaultConfig('cube-turn'))).toContain('--ct-accent: var(--wl-accent)');
    expect(buildWhitelabelCss('hop-platform', createDefaultConfig('hop-platform'))).toContain('--blue:');
    expect(buildWhitelabelCss('sokoban3d', createDefaultConfig('sokoban3d'))).not.toContain('--sb-bg:');
  });

  it('overrides only brand title/subtitle keys', () => {
    expect(brandTextFor('hoops', hoops, 'title')).toBe('神射街');
    expect(brandTextFor('hoops', hoops, 'subtitle')).toBe('STREET ACE');
    expect(brandTextFor('hoops', hoops, 'menu.tagline')).toBeNull();
    expect(brandTextFor('tilt-maze', createDefaultConfig('tilt-maze'), 'brand.title')).toBe('倾斜迷宫');
    expect(brandTextFor('whack3d', createDefaultConfig('whack3d'), 'subtitle')).toBe('WHACK 3D');
    expect(brandTextFor('lane-runner', createDefaultConfig('lane-runner'), 'app.title')).toBe('车道疾跑');
    expect(brandTextFor('hoops', hoops, 'hud.score')).toBeNull();
  });

  it('rewrites index.html title/meta/boot/canvas/generator and escapes HTML', () => {
    const html = `<!doctype html><html><head><meta name="theme-color" content="#000" /><meta name="description" content="x" /><title>old</title></head><body><canvas id="gl" class="game-canvas" aria-label="旧"></canvas><div class="boot-brand">OLD</div><div class="boot-sub">old sub</div></body></html>`;
    const cfg = normalizeConfig({ ...hoops, brand: { name: 'A<B>&"', subtitle: '副标题' } });
    const out = rewriteIndexHtml(html, cfg, { version: '0.8.0' });
    expect(out).toContain('<title>A&lt;B&gt;&amp;&quot; · 副标题</title>');
    expect(out).toContain('name="theme-color" content="#fff3f6"');
    expect(out).toContain('name="apple-mobile-web-app-title" content="A&lt;B&gt;&amp;&quot;"');
    expect(out).toContain('name="generator" content="3d-game-generator studio 0.8.0');
    expect(out).toContain('<div class="boot-brand">A&lt;B&gt;&amp;&quot;</div>');
    expect(out).toContain('<div class="boot-sub">副标题</div>');
    expect(out).toContain('aria-label="A&lt;B&gt;&amp;&quot; 3D 画面"');
    expect(escapeHtml(`<script>"x"</script>`)).toBe('&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
  });

  it('rewrites manifest with brand + theme colors + icon list intact', () => {
    const manifest = { id: './', name: 'old', short_name: 'old', start_url: './', scope: './', display: 'standalone', theme_color: '#000000', background_color: '#000000', icons: [{ src: './icons/icon-192.png', sizes: '192x192', type: 'image/png' }] };
    const out = rewriteManifest(manifest, hoops);
    expect(out.name).toBe('神射街 · STREET ACE');
    expect(out.short_name).toBe('神射街');
    expect(out.theme_color).toBe('#fff3f6');
    expect(out.background_color).toBe('#fff3f6');
    expect((out.icons as unknown[]).length).toBe(1);
    expect(out.start_url).toBe('./');
    // short_name 截断到 12 字
    const long = normalizeConfig({ ...hoops, brand: { name: '一二三四五六七八九十甲乙丙丁', subtitle: 'x' } });
    expect(rewriteManifest(manifest, long).short_name).toBe('一二三四五六七八九十甲乙');
  });

  it('builds game-config.js safe for inline embedding and licenses page/json', () => {
    const js = buildGameConfigJs(normalizeConfig({ ...hoops, brand: { name: '</script><b>x', subtitle: 'y' } }));
    expect(js).toContain('window.__GAME_CONFIG__ = ');
    expect(js).not.toContain('</script>');
    expect(js).toContain('\\u003c/script>');
    const json = buildLicensesJson(hoops, { version: '0.8.0' });
    expect((json.code as { license: string }).license).toBe('MIT');
    expect(JSON.stringify(json)).toContain('Apache-2.0');
    expect((json.localModels as unknown[]).length).toBe(3);
    const page = buildLicensesHtml(hoops, { version: '0.8.0', exportedAt: '2026-12-28' });
    expect(page).toContain('神射街');
    expect(page).toContain('Apache-2.0');
    expect(page).toContain('0.8.0');
  });
});

describe('zip writer', () => {
  it('writes a readable archive (store/deflate) with CRC32 and UTF-8 names', async () => {
    const files = [
      { name: 'index.html', data: text('<h1>hello</h1>'.repeat(50)) },
      { name: '图标/说明.txt', data: text('中文内容') },
      { name: 'tiny.bin', data: new Uint8Array([1, 2, 3]) },
    ];
    const zip = await buildZip(files);
    const b = zip.bytes;
    expect(b[0]).toBe(0x50);
    expect(b[1]).toBe(0x4b);
    expect(zip.entries).toHaveLength(3);
    expect(zip.entries.find((e) => e.name === 'tiny.bin')!.method).toBe('store');
    // 解析第一个 local file header，解出原文
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const method = dv.getUint16(8, true);
    const compSize = dv.getUint32(18, true);
    const nameLen = dv.getUint16(26, true);
    const body = b.slice(30 + nameLen, 30 + nameLen + compSize);
    let raw: Uint8Array;
    if (method === 8) {
      const ds = new DecompressionStream('deflate-raw');
      const w = ds.writable.getWriter();
      const p = new Response(ds.readable).arrayBuffer();
      void w.write(body).then(() => w.close());
      raw = new Uint8Array(await p);
    } else {
      raw = body;
    }
    expect(decode(raw)).toBe('<h1>hello</h1>'.repeat(50));
    // 结束记录签名
    expect([...b.slice(b.length - 22, b.length - 18)]).toEqual([0x50, 0x4b, 0x05, 0x06]);
    // 同一输入字节一致
    const again = await buildZip(files);
    expect(again.bytes.length).toBe(zip.bytes.length);
    expect([...again.bytes].every((v, i) => v === zip.bytes[i])).toBe(true);
  });
});

function fakeBundle(): TemplateBundle {
  const manifest = JSON.stringify({ id: './', name: '投篮机 · Hoop Shot 3D', short_name: '投篮机', start_url: './', scope: './', display: 'standalone', theme_color: '#101528', background_color: '#101528', icons: [{ src: './icons/icon-192.png', sizes: '192x192', type: 'image/png' }] });
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8" /><meta name="theme-color" content="#101528" /><meta name="description" content="old" /><link rel="manifest" href="./manifest.webmanifest" /><link rel="icon" type="image/png" href="./icons/icon-192.png" /><link rel="apple-touch-icon" href="./icons/apple-touch-icon.png" /><title>投篮机 · Hoop Shot 3D</title><script src="./game-config.js"></script><link rel="stylesheet" href="./assets/index-abc.css" /></head><body><canvas id="gl" class="game-canvas" aria-label="投篮机 3D 画面"></canvas><img class="boot-icon" src="./icons/icon-192.png" alt="" /><div class="boot-brand">HOOP SHOT 3D</div><div class="boot-sub">投篮机 · v0.7.0</div><script type="module" src="./assets/index-abc.js"></script></body></html>`;
  const files = [
    { path: 'index.html', data: text(html) },
    { path: 'manifest.webmanifest', data: text(manifest) },
    { path: 'game-config.js', data: text('window.__GAME_CONFIG__ = null;') },
    { path: 'sw.js', data: text('/* sw */') },
    { path: 'sw-assets.json', data: text('[]') },
    { path: 'icons/icon-192.png', data: new Uint8Array([137, 80, 78, 71, 1, 2, 3]) },
    { path: 'icons/icon-512.png', data: new Uint8Array([137, 80, 78, 71, 4, 5, 6]) },
    { path: 'icons/apple-touch-icon.png', data: new Uint8Array([137, 80, 78, 71, 7, 8, 9]) },
    { path: 'assets/index-abc.js', data: text('import "./three-xyz.js";') },
    { path: 'assets/index-abc.css', data: text('.hp-btn{}') },
    { path: 'assets/three-xyz.js', data: text('export const three = 1;') },
    { path: 'assets/ui/splash-portrait.webp', data: new Uint8Array([1, 2, 3, 4]) },
    { path: 'assets/models/ball.glb', data: new Uint8Array([10, 20, 30]) },
  ];
  return { slug: 'hoops', version: '0.8.0', html, js: `const icon='./icons/icon-192.png'; const splash='./assets/ui/splash-portrait.webp'; console.log('app', icon, splash);`, css: '.game-root{color:red}', files };
}

describe('export pipeline', () => {
  const base = normalizeConfig({ ...createDefaultConfig('hoops'), brand: { name: '神射街', subtitle: 'STREET ACE' }, theme: 'midnight', stylePack: 'neon', accent: '#38e8ff', options: { moving: false, classicSeconds: 30, streakLives: 5, goldenEvery: 3 } });

  it('planZipFiles(pwa) rewrites runtime files and keeps SW', () => {
    const files = planZipFiles(fakeBundle(), base, 'pwa', { version: '0.8.0', exportedAt: '2026-12-28T00:00:00.000Z' });
    const map = new Map(files.map((f) => [f.name, f.data]));
    expect(map.has('sw.js')).toBe(true);
    expect(map.has('sw-assets.json')).toBe(true);
    expect(map.has('licenses.html')).toBe(true);
    expect(map.has('licenses.json')).toBe(true);
    expect(map.has('README.txt')).toBe(true);
    const html = decode(map.get('index.html')!);
    expect(html).toContain('<title>神射街 · STREET ACE</title>');
    expect(html).toContain('<style id="g3d-whitelabel">');
    expect(html).toContain('saturate(1.32)');
    const cfgJs = decode(map.get('game-config.js')!);
    expect(cfgJs).toContain('"moving":false');
    expect(cfgJs).toContain('"sw":true');
    const manifest = JSON.parse(decode(map.get('manifest.webmanifest')!)) as Record<string, unknown>;
    expect(manifest.name).toBe('神射街 · STREET ACE');
    expect(manifest.theme_color).toBe('#070b18');
  });

  it('planZipFiles(static) drops SW assets and disables registration; icon overrides replace files', () => {
    const files = planZipFiles(fakeBundle(), base, 'static', { version: '0.8.0', icons: { 'icons/icon-192.png': new Uint8Array([9, 9, 9, 9]) } });
    const map = new Map(files.map((f) => [f.name, f.data]));
    expect(map.has('sw.js')).toBe(false);
    expect(map.has('sw-assets.json')).toBe(false);
    expect(decode(map.get('game-config.js')!)).toContain('"sw":false');
    expect([...map.get('icons/icon-192.png')!]).toEqual([9, 9, 9, 9]);
    const readme = decode(map.get('README.txt')!);
    expect(readme).toContain('静态站点包');
  });

  it('1.2.0-β 素材库自选配乐：附加文件进入 zip、sw-assets 预缓存与单文件 shim', async () => {
    const b = fakeBundle();
    const bgmData = new Uint8Array([73, 68, 51, 9, 9, 9, 9]);
    const withBgm: TemplateBundle = { ...b, files: [...b.files, { path: 'assets/audio/bgm/studio-selected.mp3', data: bgmData }] };
    const cfg = normalizeConfig({ ...base, assets: { bgm: '3d:match3-3d:bgm-night' } });
    const files = planZipFiles(withBgm, cfg, 'pwa', { version: '1.2.0' });
    const map = new Map(files.map((f) => [f.name, f.data]));
    expect([...map.get('assets/audio/bgm/studio-selected.mp3')!]).toEqual([...bgmData]);
    const swAssets = JSON.parse(decode(map.get('sw-assets.json')!)) as string[];
    expect(swAssets).toContain('./assets/audio/bgm/studio-selected.mp3');
    expect(decode(map.get('game-config.js')!)).toContain('3d:match3-3d:bgm-night');
    const single = await buildSingleHtmlFromBundle(withBgm, cfg, { version: '1.2.0' });
    expect(single.stats.embeddedFiles).toBeGreaterThan(0);
    const singleBase = await buildSingleHtmlFromBundle(b, cfg, { version: '1.2.0' });
    expect(single.stats.embeddedFiles).toBe(singleBase.stats.embeddedFiles + 1);
    expect(single.html.length).toBeGreaterThan(singleBase.html.length);
  });

  it('1.2.0-β/rc 片头视频：PWA/静态注入开场层 + SW 预缓存，单文件内联 data URI，缺失素材报错', async () => {
    const b = fakeBundle();
    const introData = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]);
    const withIntro: TemplateBundle = { ...b, files: [...b.files, { path: STUDIO_SELECTED_INTRO_PATH, data: introData }] };
    const cfg = normalizeConfig({ ...base, assets: { intro: '3d:hoops:intro', icon: '3d:bowling:icon-512', splash: '3d:cube-turn:splash-landscape' } });
    const files = planZipFiles(withIntro, cfg, 'pwa', { version: '1.2.0' });
    const map = new Map(files.map((f) => [f.name, f.data]));
    expect([...map.get(STUDIO_SELECTED_INTRO_PATH)!]).toEqual([...introData]);
    const html = decode(map.get('index.html')!);
    expect(html).toContain('id="g3d-intro-layer"');
    expect(html).toContain('id="g3d-intro-video"');
    expect(html).toContain('id="g3d-intro-skip"');
    expect(html).toContain(`src="./${STUDIO_SELECTED_INTRO_PATH}"`);
    expect(html).toContain('prefers-reduced-motion');
    expect(html).toContain('跳过开场');
    expect(decode(map.get('game-config.js')!)).toContain('"intro":"3d:hoops:intro"');
    const swAssets = JSON.parse(decode(map.get('sw-assets.json')!)) as string[];
    expect(swAssets).toContain(`./${STUDIO_SELECTED_INTRO_PATH}`);
    expect(decode(map.get('licenses.html')!)).toContain('素材库自选素材');
    expect(decode(map.get('licenses.html')!)).toContain('3d:hoops:intro');
    expect((JSON.parse(decode(map.get('licenses.json')!)) as { selectedAssets: Record<string, unknown> }).selectedAssets.intro).toBe('3d:hoops:intro');
    // 静态站点包同样注入开场层，但不含 sw-assets
    const staticFiles = planZipFiles(withIntro, cfg, 'static', { version: '1.2.0' });
    const staticMap = new Map(staticFiles.map((f) => [f.name, f.data]));
    expect(decode(staticMap.get('index.html')!)).toContain('id="g3d-intro-layer"');
    expect(staticMap.has('sw-assets.json')).toBe(false);
    // 单文件：mp4 内联为 data URI，不重复进 shim 资产表，无残留外部引用
    const single = await buildSingleHtmlFromBundle(withIntro, cfg, { version: '1.2.0' });
    expect(single.html).toContain('data:video/mp4;base64,');
    expect(single.html).toContain('id="g3d-intro-skip"');
    expect(single.html).toContain('id="g3d-intro-layer"');
    expect(single.html).not.toContain(`src="./${STUDIO_SELECTED_INTRO_PATH}"`);
    expect(single.html).not.toContain(`"${STUDIO_SELECTED_INTRO_PATH}"`);
    expect(single.stats.embeddedFiles).toBe(1);
    // 未选片头时不注入任何开场层
    const plain = planZipFiles(b, base, 'pwa', { version: '1.2.0' });
    expect(decode(new Map(plain.map((f) => [f.name, f.data])).get('index.html')!)).not.toContain('g3d-intro-layer');
    // 选了片头但 bundle 缺少视频文件：明确报错，不静默导出无声开场
    expect(() => planZipFiles(b, cfg, 'pwa', { version: '1.2.0' })).toThrow(/片头视频素材缺失/);
    await expect(buildSingleHtmlFromBundle(b, cfg, { version: '1.2.0' })).rejects.toThrow(/片头视频素材缺失/);
  });

  it('1.2.0-rc 过场与外观槽位：outro / transition / themeTexture / model 规范化、7 槽导出注入与素材库源文件排除', async () => {
    const b = fakeBundle();
    const selected = {
      icon: '3d:bowling:icon-512',
      splash: '3d:cube-turn:splash-landscape',
      intro: '3d:lane-runner:intro',
      outro: '3d:whack3d:outro',
      transition: '3d:hoops:transition',
      themeTexture: '3d:room-decor:tex-roomdecor-art-a',
      model: '3d:diorama:windmill',
    };
    const full = normalizeConfig({ ...base, assets: { ...selected, bad: '3d:x:y' } });
    expect(full.assets).toEqual(selected);
    expect(validateConfig(full).ok).toBe(true);
    for (const key of ['outro', 'transition', 'themeTexture', 'model'] as const) {
      const bad = validateConfig({ ...base, assets: { [key]: 'not-an-id' } });
      expect(bad.ok).toBe(false);
      expect(bad.errors.some((e) => e.path === `assets.${key}`)).toBe(true);
    }
    const added = [
      { path: STUDIO_SELECTED_INTRO_PATH, data: new Uint8Array([1, 2, 3, 4]) },
      { path: STUDIO_SELECTED_OUTRO_PATH, data: new Uint8Array([5, 6, 7, 8, 9]) },
      { path: STUDIO_SELECTED_TRANSITION_PATH, data: new Uint8Array([10, 11, 12]) },
      { path: STUDIO_SELECTED_THEME_TEXTURE_PATH, data: new Uint8Array([13, 14, 15]) },
      { path: STUDIO_SELECTED_MODEL_PREVIEW_PATH, data: new Uint8Array([16, 17]) },
      { path: STUDIO_SELECTED_MODEL_PATH, data: new Uint8Array([18, 19, 20]) },
    ];
    const libraryOnly = [
      'assets/video/intro.mp4',
      'assets/video/intro-master.mp4',
      'assets/video/outro.mp4',
      'assets/video/transition.mp4',
      'assets/ui/model-windmill.webp',
    ].map((path) => ({ path, data: new Uint8Array(2048).fill(9) }));
    const withAll: TemplateBundle = { ...b, files: [...b.files, ...added, ...libraryOnly] };

    const pwa = new Map(planZipFiles(withAll, full, 'pwa', { version: '1.2.0' }).map((f) => [f.name, f.data]));
    for (const f of added) expect([...pwa.get(f.path)!]).toEqual([...f.data]);
    for (const p of libraryOnly.map((f) => f.path)) expect(pwa.has(p)).toBe(false);
    const html = decode(pwa.get('index.html')!);
    expect(html).toContain('id="g3d-intro-layer"');
    expect(html).toContain('id="g3d-outro-layer"');
    expect(html).toContain('id="g3d-transition-layer"');
    expect(html).toContain('id="g3d-outro-skip"');
    expect(html).toContain(`src="./${STUDIO_SELECTED_OUTRO_PATH}"`);
    expect(html).toContain(`src="./${STUDIO_SELECTED_TRANSITION_PATH}"`);
    expect(html).toContain('id="g3d-theme-style"');
    expect(html).toContain(`--g3d-theme-texture:url("./${STUDIO_SELECTED_THEME_TEXTURE_PATH}")`);
    expect(html).toContain('id="g3d-model-badge"');
    expect(html).toContain(`src="./${STUDIO_SELECTED_MODEL_PREVIEW_PATH}"`);
    expect(html).toContain('body:has(.g3d-dialog-backdrop) #g3d-model-badge');
    expect(html).toContain('body.g3d-overlay-open #g3d-model-badge');
    expect(html).toContain('id="g3d-overlay-bridge"');
    expect(html).toContain('MutationObserver');
    expect(html).toContain('checkVisibility');
    const swAssets = JSON.parse(decode(pwa.get('sw-assets.json')!)) as string[];
    for (const f of added) expect(swAssets).toContain(`./${f.path}`);
    for (const p of libraryOnly.map((f) => f.path)) expect(swAssets).not.toContain(`./${p}`);
    const licHtml = decode(pwa.get('licenses.html')!);
    expect(licHtml).toContain('themeTexture · <code>3d:room-decor:tex-roomdecor-art-a</code>');
    expect(licHtml).toContain('model · <code>3d:diorama:windmill</code>');
    const lic = JSON.parse(decode(pwa.get('licenses.json')!)) as { selectedAssets: Record<string, unknown> };
    expect(lic.selectedAssets).toMatchObject(selected);

    // 静态站点包：同样注入全部外观层与文件，不含 SW
    const staticMap = new Map(planZipFiles(withAll, full, 'static', { version: '1.2.0' }).map((f) => [f.name, f.data]));
    expect(decode(staticMap.get('index.html')!)).toContain('id="g3d-outro-layer"');
    expect(staticMap.has('sw-assets.json')).toBe(false);
    expect(staticMap.has(STUDIO_SELECTED_MODEL_PATH)).toBe(true);

    // 单文件：mp4 / jpg / webp 内联为 data URI，GLB 进 shim payload；不残留外部路径
    const single = await buildSingleHtmlFromBundle(withAll, full, { version: '1.2.0' });
    expect(single.html).toContain('data:video/mp4;base64,');
    expect(single.html).toContain('--g3d-theme-texture:url("data:image/jpeg;base64,');
    expect(single.html).toContain('data:image/webp;base64,');
    expect(single.html).toContain('"assets/models/studio-selected-model.glb":{"mime"');
    expect(single.html).toContain('id="g3d-outro-layer"');
    expect(single.html).toContain('id="g3d-transition-layer"');
    expect(single.html).toContain('id="g3d-model-badge"');
    expect(single.html).toContain('id="g3d-overlay-bridge"');
    expect(single.html).not.toContain(`"${STUDIO_SELECTED_OUTRO_PATH}"`);
    expect(single.html).not.toContain(`"${STUDIO_SELECTED_MODEL_PREVIEW_PATH}"`);
    const singleBase = await buildSingleHtmlFromBundle(b, base, { version: '1.2.0' });
    expect(single.stats.embeddedFiles).toBe(singleBase.stats.embeddedFiles + 1);
    expect(single.stats.embeddedBytes).toBeGreaterThan(singleBase.stats.embeddedBytes);

    // 未选任何外观素材：不注入任何层
    const plainHtml = decode(new Map(planZipFiles(b, base, 'pwa', { version: '1.2.0' }).map((f) => [f.name, f.data])).get('index.html')!);
    for (const id of ['g3d-intro-layer', 'g3d-outro-layer', 'g3d-transition-layer', 'g3d-theme-style', 'g3d-model-badge', 'g3d-overlay-bridge']) expect(plainHtml).not.toContain(id);

    // 选了任一槽位但 bundle 缺少对应文件：明确报错
    const missOutro = normalizeConfig({ ...base, assets: { outro: selected.outro } });
    expect(() => planZipFiles(b, missOutro, 'pwa', { version: '1.2.0' })).toThrow(/片尾视频素材缺失/);
    await expect(buildSingleHtmlFromBundle(b, missOutro, { version: '1.2.0' })).rejects.toThrow(/片尾视频素材缺失/);
    const missModel = normalizeConfig({ ...base, assets: { model: selected.model } });
    expect(() => planZipFiles(b, missModel, 'pwa', { version: '1.2.0' })).toThrow(/3D 摆件预览素材缺失/);
    expect(() => planZipFiles({ ...b, files: [...b.files, added[4]!] }, missModel, 'pwa', { version: '1.2.0' })).toThrow(/3D 摆件模型素材缺失/);

    // 注入函数幂等（重复调用不叠加 DOM）
    const sample = '<!doctype html><html><head></head><body><div id="app"></div></body></html>';
    let h = injectThemeLayer(sample, './t.jpg');
    h = injectOutroLayer(h, './o.mp4');
    h = injectTransitionLayer(h, './t.mp4');
    h = injectModelBadge(h, './m.webp', '风车');
    h = injectOverlayBridge(h);
    const once = h;
    h = injectThemeLayer(h, './t.jpg');
    h = injectOutroLayer(h, './o.mp4');
    h = injectTransitionLayer(h, './t.mp4');
    h = injectModelBadge(h, './m.webp', '风车');
    h = injectOverlayBridge(h);
    expect(h).toBe(once);
    expect((h.match(/id="g3d-outro-layer"/g) ?? []).length).toBe(1);
    expect((h.match(/id="g3d-transition-layer"/g) ?? []).length).toBe(1);
    expect((h.match(/id="g3d-model-badge"/g) ?? []).length).toBe(1);
    expect((h.match(/id="g3d-overlay-bridge"/g) ?? []).length).toBe(1);
    // 通用外观桥只在选了主题底纹或 3D 摆件时注入（单独的片头 / 片尾 / 转场不需要）
    expect(injectAppearanceLayers(sample, { intro: { src: './i.mp4' }, transition: { src: './t.mp4' } })).not.toContain('g3d-overlay-bridge');
    expect(injectAppearanceLayers(sample, { themeTexture: './t.jpg' })).toContain('g3d-overlay-bridge');
    expect(injectAppearanceLayers(sample, { model: { preview: './m.webp', alt: '风车' } })).toContain('g3d-overlay-bridge');
  });

  it('模板自带 assets/video/intro.mp4 是素材库专用源文件：默认 PWA / 静态 / 单文件导出均不携带', async () => {
    const b = fakeBundle();
    const ownIntro = new Uint8Array(2048).fill(7);
    const withOwn: TemplateBundle = { ...b, files: [...b.files, { path: 'assets/video/intro.mp4', data: ownIntro }] };
    for (const form of ['pwa', 'static'] as const) {
      const files = planZipFiles(withOwn, base, form, { version: '1.2.0' });
      const map = new Map(files.map((f) => [f.name, f.data]));
      expect(map.has('assets/video/intro.mp4')).toBe(false);
      expect(map.has(STUDIO_SELECTED_INTRO_PATH)).toBe(false);
      expect(decode(map.get('index.html')!)).not.toContain('g3d-intro-layer');
      if (form === 'pwa') {
        const swAssets = JSON.parse(decode(map.get('sw-assets.json')!)) as string[];
        expect(swAssets).not.toContain('./assets/video/intro.mp4');
      }
    }
    const single = await buildSingleHtmlFromBundle(withOwn, base, { version: '1.2.0' });
    expect(single.html).not.toContain('data:video/mp4;base64,');
    expect(single.html).not.toContain('assets/video/intro.mp4');
    const singleBase = await buildSingleHtmlFromBundle(b, base, { version: '1.2.0' });
    expect(single.stats.embeddedFiles).toBe(singleBase.stats.embeddedFiles);
    expect(single.stats.embeddedBytes).toBe(singleBase.stats.embeddedBytes);
  });

  it('injectIntroLayer 幂等且不破坏原有 <body> 属性与脚本', () => {
    const html = '<!doctype html><html><head></head><body class="app"><main>ok</main></body></html>';
    const once = injectIntroLayer(html, './assets/video/studio-selected-intro.mp4', './assets/ui/splash-landscape.webp');
    const twice = injectIntroLayer(once, './assets/video/studio-selected-intro.mp4', './assets/ui/splash-landscape.webp');
    expect(once).toContain('<body class="app">');
    expect(once).toContain('<main>ok</main>');
    expect((once.match(/id="g3d-intro-layer"/g) ?? []).length).toBe(1);
    expect((twice.match(/id="g3d-intro-layer"/g) ?? []).length).toBe(1);
    expect(twice.match(/<main>ok<\/main>/g)?.length).toBe(1);
  });

  it('runtime config precedence: window.__GAME_CONFIG__ > hash #c= > none, template must match', () => {
    const cfg = normalizeConfig({ ...createDefaultConfig('hoops'), brand: { name: '神射街', subtitle: 'STREET ACE' }, theme: 'sakura' });
    const token = encodeConfigHash(cfg);
    expect(parseRuntimeConfig(null, '', 'hoops')).toEqual({ config: null, source: 'none' });
    expect(parseRuntimeConfig(undefined, `#c=${token}`, 'hoops').source).toBe('hash');
    expect(parseRuntimeConfig(undefined, `#c=${token}`, 'hoops').config?.brand.name).toBe('神射街');
    // 模板不匹配：忽略
    expect(parseRuntimeConfig(cfg, `#c=${token}`, 'whack3d')).toEqual({ config: null, source: 'none' });
    // window 配置优先于 hash
    const winCfg = createDefaultConfig('hoops');
    const win = parseRuntimeConfig(winCfg, `#c=${token}`, 'hoops');
    expect(win.source).toBe('window');
    expect(win.config?.theme).toBe('noir');
    // 字符串形式（如内联 JSON）
    expect(parseRuntimeConfig(JSON.stringify(winCfg), '', 'hoops').source).toBe('window');
    // 非法对象回退 hash
    expect(parseRuntimeConfig({ template: 'nope' }, `#c=${token}`, 'hoops').source).toBe('hash');
    expect(parseRuntimeConfig({ template: 'nope' }, '#c=@@@', 'hoops').source).toBe('none');
  });

  it('buildZipExport produces a compressed zip and refuses mismatched template', async () => {
    const { zip, base: b } = await buildZipExport(fakeBundle(), base, 'pwa', { version: '0.8.0' });
    expect(zip.bytes.length).toBeGreaterThan(200);
    expect(zip.entries.length).toBeGreaterThan(10);
    expect(b).toMatch(/^hoops-[0-9a-f]{8}-pwa$/);
    await expect(buildZipExport(fakeBundle(), createDefaultConfig('whack3d'), 'pwa', { version: '0.8.0' })).rejects.toThrow(/does not match/);
  });

  it('buildSingleHtmlFromBundle inlines js/css/assets/shim and leaves no external refs', async () => {
    const res = await buildSingleHtmlFromBundle(fakeBundle(), base, { version: '0.8.0', exportedAt: '2026-12-28T00:00:00.000Z' });
    expect(res.html).toContain('window.__GAME_CONFIG__ = M.config');
    expect(res.html).toContain('"template":"hoops"');
    expect(res.html).toContain('const icon=');
    expect(res.html).toContain('.game-root{color:red}');
    expect(res.html).toContain('.hp-btn--primary');
    expect(res.html).toContain('data:image/png;base64,');
    expect(res.html).toContain('data:image/webp;base64,');
    expect(res.html).not.toContain('game-config.js"></script>');
    expect(res.html).not.toContain('href="./assets/');
    expect(res.html).not.toContain('src="./assets/');
    expect(res.html).not.toMatch(/(?:src|href)="\.\/(?:assets|icons)\//);
    expect(res.html).toContain('"brand":"神射街"');
    // 图标 / 启动屏已内联为 data URI，不重复进入 shim 资产表；只剩 ball.glb 一条
    expect(res.stats.embeddedFiles).toBe(1);
    expect(res.stats.embeddedBytes).toBe(3);
    expect(res.stats.gzipFiles).toBe(0);
    expect(res.bytes).toBe(text(res.html).length);
    expect(sizeTier(res.bytes, EXPORT_LIMITS.singleSoftBytes, EXPORT_LIMITS.singleHardBytes)).toBe('ok');
    expect(sizeTier(16 * 1024 * 1024, EXPORT_LIMITS.singleSoftBytes, EXPORT_LIMITS.singleHardBytes)).toBe('warn');
    expect(sizeTier(21 * 1024 * 1024, EXPORT_LIMITS.singleSoftBytes, EXPORT_LIMITS.singleHardBytes)).toBe('fail');
  });

  it('buildSingleHtmlFromBundle uses custom icon override and escapes </script in app js', async () => {
    const bundle = fakeBundle();
    const withClose: TemplateBundle = { ...bundle, js: `${bundle.js}\nconst s = '</script>';` };
    const res = await buildSingleHtmlFromBundle(withClose, base, { version: '0.8.0', icons: { 'icons/icon-192.png': new Uint8Array([137, 80, 78, 71, 42]) } });
    expect(res.stats.escapedScriptClose).toBe(1);
    expect(res.html).toContain('<\\/script>');
    expect(res.html).toContain('data:image/png;base64,');
    expect(res.html).not.toContain('data:image/png;base64,iVBORw==');
  });
});
