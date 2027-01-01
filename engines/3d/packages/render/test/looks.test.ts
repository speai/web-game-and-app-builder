import { describe, expect, it } from 'vitest';
import {
  STYLE_PACKS,
  STYLE_PACK_KEYS,
  THEME_KEYS,
  UI_THEMES,
  getLook,
  listLooks,
} from '@games3d/render';

describe('looks baseline', () => {
  it('has 6 core themes matching the 2D naming', () => {
    expect(THEME_KEYS).toEqual(['cream', 'noir', 'mint', 'sakura', 'midnight', 'ember']);
    expect(Object.keys(UI_THEMES)).toEqual([...THEME_KEYS]);
  });

  it('splits themes into three light and three dark', () => {
    const light = THEME_KEYS.filter((key) => UI_THEMES[key].mode === 'light');
    const dark = THEME_KEYS.filter((key) => UI_THEMES[key].mode === 'dark');
    expect(light).toEqual(['cream', 'mint', 'sakura']);
    expect(dark).toEqual(['noir', 'midnight', 'ember']);
  });

  it('has 4 style packs natural / neon / dusk / film', () => {
    expect(STYLE_PACK_KEYS).toEqual(['natural', 'neon', 'dusk', 'film']);
    expect(Object.keys(STYLE_PACKS)).toEqual([...STYLE_PACK_KEYS]);
  });

  it('produces 24 unique looks (6 themes x 4 style packs)', () => {
    const looks = listLooks();
    expect(looks).toHaveLength(24);
    expect(new Set(looks.map((look) => look.id)).size).toBe(24);
    expect(looks[0]?.id).toBe('cream.natural');
    expect(looks[23]?.id).toBe('ember.film');
  });

  it('keeps all style pack numeric ranges sane', () => {
    for (const key of STYLE_PACK_KEYS) {
      const style = STYLE_PACKS[key];
      expect(style.exposure).toBeGreaterThan(0.5);
      expect(style.exposure).toBeLessThan(2);
      expect(style.environmentIntensity).toBeGreaterThan(0.3);
      expect(style.environmentIntensity).toBeLessThanOrEqual(1.5);
      expect(style.fog.density).toBeGreaterThan(0);
      expect(style.fog.density).toBeLessThan(0.1);
      expect(style.keyLight.intensity).toBeGreaterThan(0);
      expect(style.bloom.strength).toBeGreaterThan(0);
      expect(style.bloom.radius).toBeGreaterThanOrEqual(0);
      expect(style.bloom.radius).toBeLessThanOrEqual(1);
      expect(style.bloom.threshold).toBeGreaterThanOrEqual(0);
      expect(style.bloom.threshold).toBeLessThanOrEqual(1);
      expect(style.saturation).toBeGreaterThanOrEqual(0);
      expect(style.saturation).toBeLessThanOrEqual(1);
    }
    expect(STYLE_PACKS.neon.bloom.strength).toBeGreaterThan(STYLE_PACKS.natural.bloom.strength);
    expect(STYLE_PACKS.film.saturation).toBeLessThan(STYLE_PACKS.neon.saturation);
  });

  it('composes a look with theme tokens and style pack', () => {
    const look = getLook('midnight', 'neon');
    expect(look.id).toBe('midnight.neon');
    expect(look.themeTokens.accent).toBe('#38e8ff');
    expect(look.themeTokens.mode).toBe('dark');
    expect(look.style.key).toBe('neon');
  });

  it('throws on unknown theme or style pack', () => {
    expect(() => getLook('unknown' as never, 'neon')).toThrow(RangeError);
    expect(() => getLook('cream', 'unknown' as never)).toThrow(RangeError);
  });

  it('gives every theme distinct bg / ink / accent values', () => {
    const bgs = new Set(THEME_KEYS.map((key) => UI_THEMES[key].bg));
    const inks = new Set(THEME_KEYS.map((key) => UI_THEMES[key].ink));
    const accents = new Set(THEME_KEYS.map((key) => UI_THEMES[key].accent));
    expect(bgs.size).toBe(6);
    expect(inks.size).toBe(6);
    expect(accents.size).toBe(6);
  });
});