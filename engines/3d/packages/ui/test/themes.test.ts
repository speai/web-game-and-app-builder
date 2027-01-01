import { describe, expect, it } from 'vitest';
import { THEME_KEYS as RENDER_THEME_KEYS, UI_THEMES as RENDER_THEMES } from '@games3d/render';
import {
  THEME_KEYS,
  UI_THEMES,
  applyTheme,
  preferredTheme,
  themeToCssVars,
} from '@games3d/ui';

describe('ui themes', () => {
  it('exposes the same 6 themes and token values as @games3d/render', () => {
    expect(THEME_KEYS).toEqual(RENDER_THEME_KEYS);
    expect(UI_THEMES).toEqual(RENDER_THEMES);
  });

  it('maps tokens to css custom property names', () => {
    const vars = themeToCssVars('midnight');
    expect(Object.keys(vars)).toEqual([
      '--bg',
      '--surface',
      '--ink',
      '--ink-soft',
      '--accent',
      '--accent-ink',
      '--highlight',
      '--line',
    ]);
    expect(vars['--accent']).toBe('#38e8ff');
    expect(vars['--bg']).toBe('#070b18');
  });

  it('throws on unknown theme in themeToCssVars', () => {
    expect(() => themeToCssVars('vapor' as never)).toThrow(RangeError);
  });

  it('applies a theme through data attributes and inline css vars', () => {
    const props: Record<string, string> = {};
    const fakeElement = {
      dataset: {} as Record<string, string>,
      style: { setProperty: (name: string, value: string) => { props[name] = value; } },
    };
    const applied = applyTheme(fakeElement as unknown as HTMLElement, 'mint');
    expect(applied).toBe('mint');
    expect(fakeElement.dataset.theme).toBe('mint');
    expect(fakeElement.dataset.themeMode).toBe('light');
    expect(Object.keys(props)).toHaveLength(8);
    expect(props['--accent']).toBe('#12a37f');
  });

  it('rejects unknown theme in applyTheme', () => {
    const fakeElement = { dataset: {}, style: { setProperty: () => undefined } };
    expect(() => applyTheme(fakeElement as unknown as HTMLElement, 'nope' as never)).toThrow(RangeError);
  });

  it('picks preferred theme based on system dark mode', () => {
    expect(preferredTheme(false)).toBe('cream');
    expect(preferredTheme(true)).toBe('midnight');
    expect(preferredTheme(true, 'sakura', 'noir')).toBe('noir');
  });
});