import { describe, expect, it } from 'vitest';
import {
  DEFAULT_QUALITY,
  QUALITY_ORDER,
  QUALITY_PRESETS,
  QualityGovernor,
  getQualityPreset,
  lowerQuality,
  resolveQuality,
  selectInitialQuality,
} from '@games3d/render';

describe('quality presets', () => {
  it('defines exactly ultra / high / smooth in order', () => {
    expect(QUALITY_ORDER).toEqual(['ultra', 'high', 'smooth']);
    expect(Object.keys(QUALITY_PRESETS)).toEqual(['ultra', 'high', 'smooth']);
    expect(DEFAULT_QUALITY).toBe('auto');
  });

  it('matches the flagship quality contract values', () => {
    expect(QUALITY_PRESETS.ultra).toMatchObject({
      dprMax: 2.0,
      antialias: true,
      shadowMapSize: 4096,
      maxParticles: 360,
      postfx: { ssao: true, bloom: true, smaa: true },
    });
    expect(QUALITY_PRESETS.high).toMatchObject({
      dprMax: 1.5,
      shadowMapSize: 2048,
      maxParticles: 200,
      postfx: { ssao: false, bloom: true, smaa: true },
    });
    expect(QUALITY_PRESETS.smooth).toMatchObject({
      dprMax: 1.0,
      shadowMapSize: 1024,
      shadowMapEnabled: false, // 0.4.0：smooth 关实时阴影，只留接触阴影（docs/02 §1.3）
      maxParticles: 96,
      postfx: { ssao: false, bloom: false, smaa: false },
    });
  });

  it('always prefers ultra on unknown hardware, never starts at smooth', () => {
    expect(selectInitialQuality()).toBe('ultra');
    expect(selectInitialQuality({ deviceMemory: 8, hardwareConcurrency: 8, renderer: 'NVIDIA RTX 5090' })).toBe('ultra');
    expect(selectInitialQuality({ deviceMemory: 2 })).toBe('high');
    expect(selectInitialQuality({ hardwareConcurrency: 2 })).toBe('high');
    expect(selectInitialQuality({ deviceMemory: 4, renderer: 'Mali-G610' })).toBe('high');
    expect(selectInitialQuality({ deviceMemory: 2, renderer: 'ANGLE (Intel UHD Graphics)' })).toBe('high');
    expect(selectInitialQuality({ deviceMemory: 8, renderer: 'Google SwiftShader' })).toBe('high');
  });

  it('resolves auto and explicit settings', () => {
    expect(resolveQuality('auto', { deviceMemory: 8 })).toBe('ultra');
    expect(resolveQuality('auto', { deviceMemory: 2 })).toBe('high');
    expect(resolveQuality('smooth')).toBe('smooth');
    expect(getQualityPreset('auto', { hardwareConcurrency: 2 }).key).toBe('high');
    expect(getQualityPreset('high').key).toBe('high');
  });

  it('lowers tiers one step and stops at smooth', () => {
    expect(lowerQuality('ultra')).toBe('high');
    expect(lowerQuality('high')).toBe('smooth');
    expect(lowerQuality('smooth')).toBeNull();
  });
});

describe('QualityGovernor', () => {
  it('ignores invalid frame times', () => {
    const gov = new QualityGovernor('ultra');
    expect(gov.sample(0)).toBe('ultra');
    expect(gov.sample(-5)).toBe('ultra');
    expect(gov.sample(Number.NaN)).toBe('ultra');
    expect(gov.state.belowMs).toBe(0);
  });

  it('requires sustained low fps for 3 seconds before dropping', () => {
    const gov = new QualityGovernor('ultra');
    for (let i = 0; i < 90; i += 1) expect(gov.sample(33)).toBe('ultra'); // 2970ms
    expect(gov.state.quality).toBe('ultra');
    expect(gov.sample(33)).toBe('high'); // 3003ms -> drop
    expect(gov.state.downgrades).toBe(1);
    expect(gov.state.belowMs).toBe(0);
  });

  it('resets the low-fps accumulator when a healthy frame arrives', () => {
    const gov = new QualityGovernor('ultra');
    for (let i = 0; i < 60; i += 1) gov.sample(33);
    expect(gov.state.belowMs).toBeCloseTo(1980, 5);
    gov.sample(16.67);
    expect(gov.state.belowMs).toBe(0);
    expect(gov.state.quality).toBe('ultra');
  });

  it('drops at most twice and never automatically rises', () => {
    const gov = new QualityGovernor('ultra');
    for (let i = 0; i < 95; i += 1) gov.sample(40); // first drop at 75 frames (3000ms)
    expect(gov.state.quality).toBe('high');
    for (let i = 0; i < 80; i += 1) gov.sample(40);
    expect(gov.state.quality).toBe('smooth');
    for (let i = 0; i < 500; i += 1) gov.sample(40);
    expect(gov.state.quality).toBe('smooth');
    expect(gov.state.downgrades).toBe(2);
    for (let i = 0; i < 500; i += 1) gov.sample(8);
    expect(gov.state.quality).toBe('smooth');
  });

  it('reset sets a new tier and clears downgrade counters', () => {
    const gov = new QualityGovernor('ultra');
    for (let i = 0; i < 76; i += 1) gov.sample(40);
    expect(gov.state.quality).toBe('high');
    gov.reset('ultra');
    expect(gov.state).toMatchObject({ quality: 'ultra', downgrades: 0, belowMs: 0 });
  });

  it('honours custom fps floor and sustained window', () => {
    const gov = new QualityGovernor('ultra', { fpsFloor: 30, sustainedMs: 1000 });
    expect(gov.sample(40)).toBe('ultra'); // 25fps, 40ms
    for (let i = 0; i < 24; i += 1) gov.sample(40);
    expect(gov.state.quality).toBe('high');
  });
});