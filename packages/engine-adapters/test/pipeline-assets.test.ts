import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createAdapters, fetchAssetCatalog, fetchGameSpec } from '../src/index';
import { createNodeSource } from '../src/source-node';
import type { CatalogFile } from '../src/types';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const catalog = JSON.parse(readFileSync(path.join(REPO_ROOT, 'catalog', 'catalog.json'), 'utf8')) as CatalogFile;
const adapters = createAdapters(catalog);
const src = createNodeSource(REPO_ROOT);

describe('GameSpec 制作档案（getPipeline）', () => {
  it('3D 模板能读到完整档案：节点 / 门禁 / 未验证边界 / 许可模型', async () => {
    const entry = adapters['3d'].getTemplate('3d:lane-runner')!;
    const spec = await adapters['3d'].getPipeline(entry, src);
    expect(spec).not.toBeNull();
    expect(spec!.id).toBe('3d:lane-runner');
    expect(spec!.engine).toBe('3d');
    expect(spec!.nodes.length).toBeGreaterThan(15);
    expect(spec!.nodes.some((n) => n.stage === 'kernel' && n.status === 'verified')).toBe(true);
    expect(spec!.nodes.some((n) => n.id.includes(':comfy:') && n.prompt)).toBe(true);
    expect(spec!.nodes.some((n) => n.id.includes(':bgm:') && n.model?.includes('acestep'))).toBe(true);
    const video = spec!.nodes.find((n) => n.stage === 'video')!;
    expect(video.status).toBe('verified');
    expect(video.outputs.map((o) => o.path)).toEqual([
      'engines/3d/apps/lane-runner/public/assets/video/intro.mp4',
      'engines/3d/apps/lane-runner/public/assets/video/intro-master.mp4',
      'engines/3d/apps/lane-runner/public/assets/video/outro.mp4',
      'engines/3d/apps/lane-runner/public/assets/video/transition.mp4',
    ]);
    expect(video.model).toContain('wan2.2_i2v_high_noise_14B_nvfp4');
    expect(video.prompt && video.prompt.length).toBeGreaterThan(10);
    expect(typeof video.seed).toBe('number');
    expect(video.license).toContain('CC BY 4.0');
    for (const gid of ['video-qc', 'video-qc-master', 'video-qc-outro', 'video-qc-transition', 'smoke', 'pwa', 'adapt', 'budget']) {
      expect(spec!.gates.find((g) => g.id === gid)!.status).toBe('pass');
    }
    expect(spec!.gates.filter((g) => g.status === 'pass').length).toBeGreaterThanOrEqual(9);
    expect(spec!.gates.find((g) => g.id === 'unit')!.status).toBe('unknown');
    expect(spec!.unverified.join('\n')).toContain('真机');
    expect(spec!.unverified.join('\n')).toContain('过场视频四槽位');
    expect(spec!.licenseSummary.models.every((m) => m.decision === 'approved')).toBe(true);
    expect(spec!.stats.nodes).toBe(spec!.nodes.length);
  });

  it('2D 模板能读到完整档案：L0 AI 主视觉 verified、L1 BGM 跨引擎复用 verified、上游 7 模型全 approved、L2 缺口如实声明', async () => {
    const entry = adapters['2d'].getTemplate('2d:2048')!;
    const spec = await adapters['2d'].getPipeline(entry, src);
    expect(spec).not.toBeNull();
    expect(spec!.id).toBe('2d:2048');
    const ai = spec!.nodes.find((n) => n.stage === 'texture')!;
    expect(ai.status).toBe('verified');
    expect(ai.outputs[0]!.path).toBe('library/2d/2048/keyart.webp');
    const bgm = spec!.nodes.find((n) => n.stage === 'audio')!;
    expect(bgm.status).toBe('verified');
    expect(bgm.outputs[0]!.path).toBe('engines/3d/apps/match3-3d/public/assets/audio/bgm/bgm-candy.mp3');
    expect(spec!.licenseSummary.models.map((m) => m.token)).toEqual([
      'z_image_turbo_int8_convrot.safetensors',
      'qwen_3_4b.safetensors',
      'ae.safetensors',
      'acestep_v1.5_xl_turbo_bf16.safetensors',
      'ace_1.5_vae.safetensors',
      'qwen_0.6b_ace15.safetensors',
      'qwen_4b_ace15.safetensors',
    ]);
    expect(spec!.licenseSummary.models.every((m) => m.decision === 'approved' && m.outputTerms === 'no-restrictions')).toBe(true);
    expect(spec!.unverified.join('\n')).toContain('L0 主视觉已接入');
    expect(spec!.unverified.join('\n')).toContain('L1 循环 BGM 已通过跨引擎复用');
    expect(spec!.unverified.join('\n')).not.toContain('2D 全面 AI 化尚未落地');
  });

  it('未知模板 / 错误引擎返回 null（不抛错）', async () => {
    expect(await fetchGameSpec('3d', 'no-such-template', src)).toBeNull();
    const entry = adapters['2d'].getTemplate('2d:2048')!;
    expect(await fetchGameSpec('3d', entry.slug, src)).toBeNull();
  });
});

describe('素材独立库（Asset Forge）目录读取', () => {
  it('读到 1,455 件素材（3D 1,243 含 80 条过场视频 + 2D 主视觉 123 + L2 底纹 89）、两种对外许可、零附加条件上游模型', async () => {
    const cat = await fetchAssetCatalog(src);
    expect(cat).not.toBeNull();
    expect(cat!.counts.published).toBe(1455);
    expect(cat!.counts.excluded).toBe(0);
    expect(cat!.counts.byEngine).toEqual({ '2d': 212, '3d': 1243 });
    expect(cat!.licenses['CC-BY-4.0'].requiresAttribution).toBe(true);
    expect(cat!.licenses['CC0-1.0'].requiresAttribution).toBe(false);
    expect(cat!.assets.filter((a) => a.license === 'CC-BY-4.0').length).toBe(949);
    expect(cat!.assets.filter((a) => a.license === 'CC0-1.0').length).toBe(506);
    expect(cat!.upstreamModels.every((m) => m.commercialUse === 'allowed' && m.outputTerms === 'no-restrictions')).toBe(true);
    // 素材按 usedBy 反查，能对应回 3D 模板
    const rogue = cat!.assets.filter((a) => a.usedBy.includes('3d:rogue3d'));
    expect(rogue.length).toBe(cat!.apps['rogue3d']!.assets);
    expect(rogue.every((a) => a.attribution.length > 20)).toBe(true);
    // 2D 素材：123 张主视觉 + 89 张 L2 底纹全部挂到对应 2D 模板，AI 模型只用零附加条件三件套
    const k2d = cat!.assets.filter((a) => a.engine === '2d');
    expect(k2d.length).toBe(212);
    expect(k2d.filter((a) => a.type === 'keyart').length).toBe(123);
    expect(k2d.filter((a) => a.type === 'texture').length).toBe(89);
    expect(k2d.every((a) => a.kind === 'image' && a.license === 'CC-BY-4.0' && a.usedBy.length === 1 && a.usedBy[0] === `2d:${a.app}`)).toBe(true);
    expect(k2d.every((a) => a.aiModels.length === 3 && a.aiModels.every((m) => ['Apache-2.0', 'MIT'].includes(m.license)))).toBe(true);
    expect(k2d.find((a) => a.id === '2d:2048:keyart')).toBeTruthy();
    expect(k2d.find((a) => a.id === '2d:2048:texture')).toBeTruthy();
    // 过场视频：80 条（片头轻量 20 + 片头高清母版 20 + 片尾 20 + 开局转场 20）全部可独立下载、CC BY 4.0、署名含 Wan2.2 上游模型与五件套
    const vids = cat!.assets.filter((a) => a.kind === 'video');
    expect(vids).toHaveLength(80);
    expect(vids.every((v) => v.type === 'video' && v.license === 'CC-BY-4.0' && v.origin === 'ai' && /片头视频|片头母版视频|片尾视频|开局转场视频/.test(v.title) && v.aiModels.length === 5 && v.aiModels.every((m) => m.license === 'Apache-2.0') && v.url.startsWith('/forge-assets/assetforge/file/') && v.attribution.includes('Wan2.2') && v.usedBy.length === 1)).toBe(true);
    for (const slot of ['intro', 'intro-master', 'outro', 'transition']) {
      expect(vids.filter((v) => v.sourceId === slot)).toHaveLength(20);
    }
    const wanTokens = new Set(vids[0]!.aiModels.map((m) => m.token));
    expect(wanTokens.size).toBe(5);
    const wanUp = cat!.upstreamModels.filter((m) => wanTokens.has(m.token));
    expect(wanUp).toHaveLength(5);
    expect(wanUp.every((m) => m.decision === 'approved' && m.license === 'Apache-2.0' && m.usedByAssets === 80)).toBe(true);
    expect(vids.find((v) => v.id === '3d:lane-runner:intro')).toBeTruthy();
    expect(vids.find((v) => v.id === '3d:lane-runner:intro-master')).toBeTruthy();
    expect(vids.find((v) => v.id === '3d:lane-runner:outro')).toBeTruthy();
    expect(vids.find((v) => v.id === '3d:lane-runner:transition')).toBeTruthy();
    // L1 BGM 复用：3D 资产 usedBy 追加 2d:<slug>，文件仍是 1,243 件 3D 资产的一部分
    const bgm2048 = cat!.assets.filter((a) => a.type === 'bgm' && a.usedBy.includes('2d:2048'));
    expect(bgm2048).toHaveLength(1);
    expect(bgm2048[0]!.id).toBe('3d:match3-3d:bgm-candy');
    expect(cat!.assets.filter((a) => a.type === 'bgm' && a.usedBy.some((u) => u.startsWith('2d:')))).toHaveLength(51);
  });
});
