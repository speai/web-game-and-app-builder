import { describe, expect, it } from 'vitest';
import {
  AriaAnnouncer,
  HAPTIC_CUES,
  HAPTIC_PATTERNS,
  Haptics,
  computeFocusNav,
  hapticPattern,
  isFocusableLike,
} from '@games3d/ui';
import { pickInitialFocusIndex } from '@games3d/ui';

function fakeElement() {
  const attrs = new Map<string, string>();
  let removed = false;
  const node = {
    textContent: '',
    setAttribute: (name: string, value: string) => {
      attrs.set(name, value);
    },
    getAttribute: (name: string) => attrs.get(name) ?? null,
    remove: () => {
      removed = true;
    },
    attrs,
    get removed() {
      return removed;
    },
  };
  return node;
}

describe('a11y focus navigation', () => {
  it('cycles forward and backward with wrap-around', () => {
    expect(computeFocusNav(3, 0)).toBe(1);
    expect(computeFocusNav(3, 1)).toBe(2);
    expect(computeFocusNav(3, 2)).toBe(0);
    expect(computeFocusNav(3, 0, true)).toBe(2);
    expect(computeFocusNav(3, 2, true)).toBe(1);
  });

  it('starts from the ends when nothing is focused', () => {
    expect(computeFocusNav(3, -1)).toBe(0);
    expect(computeFocusNav(3, -1, true)).toBe(2);
    expect(computeFocusNav(3, 9)).toBe(0);
  });

  it('returns -1 when there is nothing focusable', () => {
    expect(computeFocusNav(0, 0)).toBe(-1);
    expect(computeFocusNav(0, -1, true)).toBe(-1);
  });

  it('filters disabled, hidden, aria-hidden and tabindex=-1 elements', () => {
    const attrs: Record<string, string> = {};
    const base = { disabled: false, hidden: false, getAttribute: (name: string) => attrs[name] ?? null };
    expect(isFocusableLike(base)).toBe(true);
    expect(isFocusableLike({ ...base, disabled: true })).toBe(false);
    expect(isFocusableLike({ ...base, hidden: true })).toBe(false);
    attrs['tabindex'] = '-1';
    expect(isFocusableLike(base)).toBe(false);
    attrs['tabindex'] = '0';
    attrs['aria-hidden'] = 'true';
    expect(isFocusableLike(base)).toBe(false);
    attrs['aria-hidden'] = 'false';
    attrs['disabled'] = '';
    expect(isFocusableLike(base)).toBe(false);
  });
});

describe('AriaAnnouncer', () => {
  it('configures a polite live region by default and records messages', () => {
    const element = fakeElement();
    const announcer = new AriaAnnouncer({ element: element as unknown as HTMLElement });
    expect(element.attrs.get('role')).toBe('status');
    expect(element.attrs.get('aria-live')).toBe('polite');
    expect(element.attrs.get('aria-atomic')).toBe('true');
    announcer.announceNow('分数 120');
    expect(element.textContent).toBe('分数 120');
    expect(announcer.lastMessage).toBe('分数 120');
    announcer.announceNow('连击 ×5');
    expect(announcer.messages).toEqual(['分数 120', '连击 ×5']);
  });

  it('supports assertive politeness and ignores blank text', () => {
    const element = fakeElement();
    const announcer = new AriaAnnouncer({ politeness: 'assertive', element: element as unknown as HTMLElement });
    expect(element.attrs.get('aria-live')).toBe('assertive');
    announcer.announceNow('   ');
    expect(announcer.messages).toEqual([]);
    expect(announcer.lastMessage).toBeNull();
  });

  it('announce clears text synchronously and writes after a tick', async () => {
    const element = fakeElement();
    const announcer = new AriaAnnouncer({ element: element as unknown as HTMLElement });
    announcer.announceNow('旧消息');
    announcer.announce('新消息');
    expect(element.textContent).toBe('');
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(element.textContent).toBe('新消息');
    expect(announcer.lastMessage).toBe('新消息');
  });

  it('removes its element on dispose', () => {
    const element = fakeElement();
    const announcer = new AriaAnnouncer({ element: element as unknown as HTMLElement });
    announcer.dispose();
    expect(element.removed).toBe(true);
  });
});

describe('dialog focus helper', () => {
  it('focuses the primary action first, else the first action, else -1', () => {
    expect(pickInitialFocusIndex([{ id: 'a', label: 'A' }, { id: 'b', label: 'B', primary: true }])).toBe(1);
    expect(pickInitialFocusIndex([{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }])).toBe(0);
    expect(pickInitialFocusIndex([])).toBe(-1);
  });
});

describe('Haptics', () => {
  it('defines 7 semantic cues with non-empty patterns', () => {
    expect(HAPTIC_CUES).toEqual(['light', 'medium', 'heavy', 'success', 'warning', 'error', 'selection']);
    for (const cue of HAPTIC_CUES) {
      expect(HAPTIC_PATTERNS[cue].length).toBeGreaterThan(0);
      expect(hapticPattern(cue)).toBe(HAPTIC_PATTERNS[cue]);
    }
    expect(() => hapticPattern('nope' as never)).toThrow(RangeError);
  });

  it('passes patterns to the injected driver and respects enabled flag', () => {
    const calls: Array<readonly number[]> = [];
    const haptics = new Haptics({ vibrate: (pattern) => { calls.push(pattern); return true; } });
    expect(haptics.isSupported).toBe(true);
    expect(haptics.trigger('success')).toBe(true);
    expect(calls).toEqual([[12, 40, 18]]);
    haptics.setEnabled(false);
    expect(haptics.trigger('light')).toBe(false);
    expect(calls).toHaveLength(1);
  });

  it('degrades silently when unsupported or driver throws', () => {
    const unsupported = new Haptics({ vibrate: undefined });
    // 在 Node 环境没有 navigator.vibrate，应不支持且不抛错
    expect(unsupported.trigger('heavy')).toBe(false);
    const throwing = new Haptics({ vibrate: () => { throw new Error('denied'); } });
    expect(throwing.trigger('error')).toBe(false);
  });
});