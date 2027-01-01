import { describe, expect, it } from 'vitest';
import { STUDIO_HDRI_BASE64, STUDIO_HDRI_META } from '../src/env/studio-hdri.js';

describe('影棚 HDRI 2.0（Blender Cycles equirect）', () => {
  it('元信息与内嵌 base64 一致，且是合法的 Radiance HDR', () => {
    const bin = atob(STUDIO_HDRI_BASE64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    expect(bytes.length).toBe(STUDIO_HDRI_META.bytes);
    let head = '';
    for (let i = 0; i < 128 && i < bytes.length; i += 1) {
      const b = bytes[i];
      if (b !== undefined) head += String.fromCharCode(b);
    }
    expect(head.startsWith('#?RADIANCE') || head.startsWith('#?RGBE')).toBe(true);
    expect(head).toContain('FORMAT=32-bit_rle_rgbe');
    expect(head).toContain(`-Y ${STUDIO_HDRI_META.height} +X ${STUDIO_HDRI_META.width}`);
    // 256×128：PMREM 预过滤后的柔和影棚光足够，且 base64 仅 70KB，不撑破 Studio 单入口 app.js 1.2MB 预算
    expect(STUDIO_HDRI_META.width).toBe(256);
    expect(STUDIO_HDRI_META.height).toBe(128);
    expect(STUDIO_HDRI_META.license).toBe('CC0-1.0');
    expect(STUDIO_HDRI_META.sha256).toMatch(/^[0-9a-f]{64}$/);
  });
});