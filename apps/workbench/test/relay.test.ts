import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { CatalogEntry, CatalogFile, EngineConfig } from '../../../packages/engine-adapters/src/types';
import {
  RELAY_LINKS,
  RELAY_MAX_BYTES,
  RELAY_SLOT_KEY,
  applyRelay,
  buildRelay,
  decodeRelay,
  encodeRelay,
  readRelaySlot,
  relayLinksFrom,
  relayTo,
  writeRelaySlot,
  type RelayPayload,
} from '../src/relay';

const catalog = JSON.parse(readFileSync(resolve(__dirname, '../../../catalog/catalog.json'), 'utf8')) as CatalogFile;
const entry = (slug: string): CatalogEntry => {
  const e = catalog.entries.find((x) => x.engine === 'web' && x.slug === slug);
  if (!e) throw new Error(`missing web:${slug}`);
  return e;
};
const cfgOf = (slug: string, overrides: Record<string, unknown> = {}): EngineConfig => {
  const defaults = Object.fromEntries(
    entry(slug).options.map((o) => [o.key, Array.isArray(o.default) ? [...o.default] : o.default]),
  ) as EngineConfig['options'];
  return {
    engine: 'web',
    slug,
    name: slug,
    tagline: '',
    description: '',
    theme: 'midnight',
    lang: 'zh',
    options: { ...defaults, ...(overrides as EngineConfig['options']) },
  };
};
const memStorage = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    dump: () => m,
  };
};

describe('App Relay 协议（docs/09 §3.5）', () => {
  it('至少 4 条接力链、覆盖 5 个来源应用', () => {
    expect(RELAY_LINKS.length).toBeGreaterThanOrEqual(4);
    expect(new Set(RELAY_LINKS.map((l) => l.from)).size).toBeGreaterThanOrEqual(4);
    for (const l of RELAY_LINKS) {
      expect(entry(l.from).slug).toBe(l.from);
      expect(entry(l.to).slug).toBe(l.to);
    }
    expect(relayLinksFrom('sound-garden').length).toBe(2);
    expect(relayLinksFrom('pomodoro')).toEqual([]);
  });

  it('编码 / 解码往返，接受中文与嵌套数据', () => {
    const p: RelayPayload = { v: 1, from: 'countdown', kind: 'date', data: { label: '生日 · 倒数', targetDate: '2027-12-31T23:59' } };
    const token = encodeRelay(p);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeRelay(token)).toEqual(p);
  });

  it('非法载荷静默拒绝：坏 base64、错版本、错 kind、超长、非对象 data', () => {
    expect(decodeRelay('')).toBeNull();
    expect(decodeRelay('%%%')).toBeNull();
    expect(decodeRelay(encodeRelay({ v: 2, from: 'x', kind: 'color', data: {} } as unknown as RelayPayload))).toBeNull();
    expect(decodeRelay(encodeRelay({ v: 1, from: 'x', kind: 'evil', data: {} } as unknown as RelayPayload))).toBeNull();
    expect(decodeRelay(encodeRelay({ v: 1, from: 'x', kind: 'color', data: [] } as unknown as RelayPayload))).toBeNull();
    expect(decodeRelay('A'.repeat(RELAY_MAX_BYTES * 2 + 1))).toBeNull();
    const big = encodeRelay({ v: 1, from: 'x', kind: 'color', data: { blob: 'a'.repeat(RELAY_MAX_BYTES + 100) } });
    expect(decodeRelay(big)).toBeNull();
  });

  it('临时槽 sfweb:relay：写入后读回一致；内容被篡改时读回 null', () => {
    const st = memStorage();
    const p: RelayPayload = { v: 1, from: 'color-palette', kind: 'color', data: { baseColor: '#ff8800', harmony: 'triadic' } };
    expect(writeRelaySlot(p, st)).toBeTruthy();
    expect(st.getItem(RELAY_SLOT_KEY)).toContain('token');
    expect(readRelaySlot(st)).toEqual(p);
    st.setItem(RELAY_SLOT_KEY, JSON.stringify({ token: 'bm90LWpzb24' }));
    expect(readRelaySlot(st)).toBeNull();
  });

  it('色彩链：color-palette 主色 → monster-tailor body；非法颜色回退不变', () => {
    const st = memStorage();
    const from = cfgOf('color-palette', { baseColor: '#FF8800' });
    const to = cfgOf('monster-tailor');
    const out = relayTo('color-palette', 'monster-tailor', from, entry('monster-tailor'), to, { storage: st });
    expect(out.ok).toBe(true);
    expect(out.written).toEqual(['body']);
    expect(to.options.body).toBe('#ff8800');
    const bad = relayTo('color-palette', 'monster-tailor', cfgOf('color-palette', { baseColor: 'red' }), entry('monster-tailor'), cfgOf('monster-tailor'), { storage: st });
    expect(bad.ok).toBe(false);
  });

  it('声音链：sound-garden 调式 / 速度 → marble-records 与 beat-blocks', () => {
    const st = memStorage();
    const from = cfgOf('sound-garden', { scale: 'minor', tempo: 97 });
    const marble = cfgOf('marble-records');
    const a = relayTo('sound-garden', 'marble-records', from, entry('marble-records'), marble, { storage: st });
    expect(a.ok).toBe(true);
    expect(marble.options.scale).toBe('minor');
    expect(marble.options.bpm).toBe(95);
    const beat = cfgOf('beat-blocks');
    const b = relayTo('sound-garden', 'beat-blocks', from, entry('beat-blocks'), beat, { storage: st });
    expect(b.ok).toBe(true);
    expect(beat.options.bpm).toBe(98);
    // 越界夹紧：tempo=999 → marble 140 / beat 150
    const loud = cfgOf('sound-garden', { scale: 'unknown', tempo: 999 });
    const m2 = cfgOf('marble-records');
    relayTo('sound-garden', 'marble-records', loud, entry('marble-records'), m2, { storage: st });
    expect(m2.options.scale).toBe('pentatonic');
    expect(m2.options.bpm).toBe(140);
  });

  it('卡片链：flashcards 牌组 → memory-palace items（按语言）', () => {
    const st = memStorage();
    const from = cfgOf('flashcards', { deck: 'words' });
    const en = cfgOf('memory-palace');
    const out = relayTo('flashcards', 'memory-palace', from, entry('memory-palace'), en, { en: true, storage: st });
    expect(out.ok).toBe(true);
    expect(en.options.items).toEqual(['Grain Buds', 'Awakening', 'White Dew', 'Frost', 'Grain Rain', 'Clear Bright']);
    const zh = cfgOf('memory-palace');
    applyRelay(entry('memory-palace'), zh, { v: 1, from: 'flashcards', kind: 'deck', data: { deck: 'nope' } }, false);
    expect((zh.options.items as string[]).length).toBe(6);
    expect(zh.options.items).toEqual(['标签', '样式表', '脚本', '链接', '按钮', '表单']);
  });

  it('今日链：mood-weather → today-cinema；countdown → invitation', () => {
    const st = memStorage();
    const cinema = cfgOf('today-cinema');
    const a = relayTo('mood-weather', 'today-cinema', cfgOf('mood-weather', { mood: 'rainy' }), entry('today-cinema'), cinema, { storage: st });
    expect(a.ok).toBe(true);
    expect(cinema.options.mood).toBe('calm');
    const inv = cfgOf('invitation');
    const b = relayTo('countdown', 'invitation', cfgOf('countdown', { label: 'Launch Day', targetDate: '2027-12-31T23:59' }), entry('invitation'), inv, { storage: st });
    expect(b.ok).toBe(true);
    expect(inv.options.eventDate).toBe('2027-12-31T23:59');
    expect(inv.options.message).toBe('诚挚邀请：Launch Day');
  });

  it('来源应用没有接力链时不生成载荷', () => {
    expect(buildRelay('pomodoro', cfgOf('pomodoro'))).toBeNull();
    expect(relayTo('pomodoro', 'monster-tailor', cfgOf('pomodoro'), entry('monster-tailor'), cfgOf('monster-tailor'), { storage: memStorage() }).ok).toBe(false);
  });
});
