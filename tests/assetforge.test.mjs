import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cat = JSON.parse(readFileSync(join(ROOT, 'assetforge/catalog.json'), 'utf8'));
const attributionMd = readFileSync(join(ROOT, 'assetforge/ATTRIBUTION.md'), 'utf8');
const licenses = JSON.parse(readFileSync(join(ROOT, 'schemas/asset-catalog.schema.json'), 'utf8'));

test('assetforge 基线：3D 1,243 件（含 80 条过场视频：片头轻量/高清母版 + 片尾 + 开局转场）+ 2D 主视觉 123 张 + L2 底纹 89 张 = 1,455 件全部入选', () => {
  assert.equal(cat.schemaVersion, '1.0');
  const a3d = cat.assets.filter((a) => a.engine === '3d');
  const a2d = cat.assets.filter((a) => a.engine === '2d');
  assert.equal(a3d.length, 1243);
  const videos = a3d.filter((a) => a.type === 'video');
  assert.equal(videos.length, 80);
  assert.equal(a3d.filter((a) => a.type === 'video' && a.kind === 'video').length, 80);
  assert.equal(videos.filter((v) => v.sourceId === 'intro').length, 20);
  assert.equal(videos.filter((v) => v.sourceId === 'intro-master').length, 20);
  assert.equal(videos.filter((v) => v.sourceId === 'outro').length, 20);
  assert.equal(videos.filter((v) => v.sourceId === 'transition').length, 20);
  assert.equal(a2d.length, 212);
  assert.equal(a2d.filter((a) => a.type === 'keyart').length, 123);
  assert.equal(a2d.filter((a) => a.type === 'texture').length, 89);
  assert.equal(cat.counts.total, 1455);
  assert.equal(cat.counts.published, 1455);
  assert.equal(cat.counts.excluded, 0);
  assert.equal(cat.assets.length, 1455);
  assert.deepEqual(cat.counts.byEngine, { '2d': 212, '3d': 1243 });
  const bytes3d = a3d.reduce((s, a) => s + a.bytes, 0);
  assert.equal(bytes3d, 303277608);
  assert.equal(cat.counts.bytes, bytes3d + a2d.reduce((s, a) => s + a.bytes, 0));
  assert.equal(cat.counts.bytes, 308697364);
  assert.equal(cat.counts.byLicense['CC-BY-4.0'], 657 + 80 + 212);
  assert.equal(cat.counts.byLicense['CC0-1.0'], 506);
  assert.deepEqual(cat.counts.byOrigin, { ai: 308 + 80 + 212, blender: 349, procedural: 506 });
  assert.deepEqual(cat.counts.byType, { keyart: 123, texture: 358, icon: 80, splash: 40, model: 349, sfx: 367, bgm: 58, video: 80 });
  assert.equal(Object.keys(cat.apps).length, 143);
  assert.equal(Object.values(cat.apps).reduce((s, a) => s + a.assets, 0), 1455);
  assert.equal(cat.kinds.length, 4);
  assert.equal(cat.types.length, 8);
  assert.ok(licenses.required.every((k) => k in cat));
});

test('每条素材都可下载：文件存在、字节数与 sha256 一致、URL 走素材工坊受控路径', () => {
  const ids = new Set();
  for (const a of cat.assets) {
    assert.ok(!ids.has(a.id), `素材 id 重复：${a.id}`);
    ids.add(a.id);
    assert.equal(a.id, `${a.engine}:${a.app}:${a.sourceId}`);
    const abs = join(ROOT, a.file);
    assert.ok(existsSync(abs), `${a.id} 文件不存在：${a.file}`);
    assert.equal(statSync(abs).size, a.bytes, `${a.id} 字节数不一致`);
    assert.match(a.sha256, /^[a-f0-9]{64}$/);
    if (a.engine === '3d') {
      assert.match(a.id, /^3d:[a-z0-9-]+:[A-Za-z0-9._-]+$/);
      const expectedUrl = `/forge-assets/assetforge/file/${a.app}/${a.file.split('/public/')[1]}`;
      assert.equal(a.url, expectedUrl, `${a.id} 下载 URL 不符合约定`);
      assert.ok(a.file.startsWith(`engines/3d/apps/${a.app}/public/`), `${a.id} 的 file 必须在 3D 应用 public 目录下`);
    } else {
      assert.equal(a.engine, '2d');
      assert.ok(['keyart', 'texture'].includes(a.type));
      assert.equal(a.kind, 'image');
      assert.equal(a.file, `library/2d/${a.app}/${a.sourceId}.webp`);
      assert.equal(a.url, `/forge-assets/assetforge/file/2d/${a.app}/${a.sourceId}.webp`);
      assert.ok(a.bytes <= (a.type === 'keyart' ? 260000 : 80000), `${a.id} 超出单件预算`);
    }
    assert.ok(a.usedBy.includes(`${a.engine}:${a.app}`));
    assert.ok(a.tags.includes(a.app) && a.tags.includes(a.type));
    assert.ok(a.appTitle.length > 0);
  }
});

test('2D L1 BGM 跨引擎复用：123 个 2D 模板各挂 1 首 3D 已入库 BGM（51 首，文件不重复）', () => {
  const reused = cat.assets.filter((a) => a.type === 'bgm' && a.usedBy.some((u) => u.startsWith('2d:')));
  assert.equal(reused.length, 51);
  assert.ok(reused.every((a) => a.engine === '3d' && a.tags.includes('reused-by-2d')));
  assert.equal(reused.reduce((n, a) => n + a.usedBy.filter((u) => u.startsWith('2d:')).length, 0), 123);
  for (const a of cat.assets.filter((x) => x.engine === '2d')) {
    const bgmForApp = cat.assets.filter((b) => b.type === 'bgm' && b.usedBy.includes(`2d:${a.app}`));
    assert.equal(bgmForApp.length, 1, `${a.app} 应恰有 1 首复用 BGM`);
    assert.ok(['CC-BY-4.0', 'CC0-1.0'].includes(bgmForApp[0].license));
  }
  assert.equal(cat.counts.total, 1455, '复用不改素材总数（文件只保留一份）');
});

test('对外授权与署名文本逐条正确（CC BY 4.0 / CC0 1.0）', () => {
  for (const a of cat.assets) {
    if (a.origin === 'procedural') {
      assert.equal(a.license, 'CC0-1.0', `${a.id} 程序化原创应为 CC0`);
      assert.equal(a.upstreamLicense, 'CC0-1.0');
      assert.ok(a.attribution.includes('CC0 1.0'), `${a.id} 缺 CC0 链接`);
      assert.equal(a.aiModels.length, 0);
    } else {
      assert.equal(a.license, 'CC-BY-4.0', `${a.id} AI / Blender 产出应为 CC BY 4.0`);
      assert.ok(a.attribution.includes('© SpecForge Contributors'), `${a.id} 缺署名主体`);
      assert.ok(a.attribution.includes('https://creativecommons.org/licenses/by/4.0/'), `${a.id} 缺许可链接`);
      assert.ok(a.attribution.includes(a.id), `${a.id} 署名缺素材来源 id`);
    }
    if (a.origin === 'ai') {
      assert.ok(a.aiModels.length >= 3, `${a.id} 缺上游模型列表`);
      assert.ok(a.prompt && a.prompt.length > 10, `${a.id} 缺提示词`);
      assert.equal(typeof a.seed, 'number', `${a.id} 缺 seed`);
      for (const m of a.aiModels) {
        assert.ok(['Apache-2.0', 'MIT'].includes(m.license), `${a.id} 模型许可非零附加条件：${m.name}`);
        assert.ok(!/minimax|ltx|hunyuan|flux1-dev|klein-9b|qwen-image-2\.1|moss/i.test(m.token), `${a.id} 引用了被排除的模型：${m.token}`);
      }
    }
    if (a.origin === 'blender') {
      assert.ok(a.model && a.model.endsWith('.blend'), `${a.id} Blender 素材应记录 .blend 源文件`);
      assert.equal(a.aiModels.length, 0);
      assert.ok(a.note.length > 0);
    }
  }
  // 上游模型清单与排除清单
  assert.equal(cat.upstreamModels.length, 12);
  assert.ok(cat.upstreamModels.filter((m) => m.token.startsWith('wan2.2_i2v_') || ['umt5_xxl_fp8_e4m3fn_scaled.safetensors', 'wan_2.1_vae.safetensors', 'clip_vision_h.safetensors'].includes(m.token)).length === 5, 'Wan2.2 I2V 五件套应进入上游模型表');
  assert.equal(cat.upstreamModels.filter((m) => m.usedByAssets === 80 && m.token.startsWith('wan2.2_i2v_')).length, 2, '两个 I2V 主模型各被 80 条过场视频引用');
  for (const m of cat.upstreamModels) {
    assert.equal(m.decision, 'approved');
    assert.equal(m.commercialUse, 'allowed');
    assert.equal(m.outputTerms, 'no-restrictions');
    assert.ok(['Apache-2.0', 'MIT'].includes(m.license));
  }
  assert.deepEqual(
    cat.policy.excludedModels.map((m) => m.token).sort(),
    [
      'flux1-dev-fp8.safetensors',
      'flux2-klein-9b-bf16.safetensors',
      'moss_image_sft_int8_convrot.safetensors',
      'moss_image_sft_nvfp4.safetensors',
      'qwen-image-2.1-omni-v0.2-INT8-ConvRot-comfy.safetensors',
    ],
  );
});

test('ATTRIBUTION.md 覆盖全部 1,455 件素材，含 143 个来源分组与上游许可表', () => {
  const lines3d = attributionMd.split('\n').filter((l) => l.startsWith('- `3d:'));
  const lines2d = attributionMd.split('\n').filter((l) => l.startsWith('- `2d:'));
  assert.equal(lines3d.length, 1243);
  assert.equal(lines2d.length, 212);
  assert.equal(lines3d.filter((l) => l.includes('CC BY 4.0')).length, 657 + 80);
  assert.equal(lines3d.filter((l) => l.includes('CC0 1.0')).length, 506);
  assert.equal(lines2d.filter((l) => l.includes('CC BY 4.0')).length, 212);
  for (const a of Object.values(cat.apps)) {
    const label = a.engine === '2d' ? '2D' : '3D';
    assert.ok(attributionMd.includes(`### ${label} · ${a.title}（${a.slug}）`), `缺少 ${a.slug} 分组`);
  }
  assert.ok(attributionMd.includes('## 怎么署名'));
  assert.ok(attributionMd.includes('## 上游模型许可'));
  assert.ok(attributionMd.includes('## 已排除模型'));
  assert.ok(attributionMd.includes('no-restrictions'));
  // 过场视频逐条：80 条（片头轻量 20 + 片头母版 20 + 片尾 20 + 开局转场 20）、署名含 Wan2.2 与对外 CC BY 4.0
  const videos = cat.assets.filter((a) => a.type === 'video');
  assert.equal(videos.length, 80);
  assert.ok(videos.every((v) => /片头视频|片头母版视频|片尾视频|开局转场视频/.test(v.title) && v.kind === 'video' && v.license === 'CC-BY-4.0' && v.attribution.includes('Wan2.2') && attributionMd.includes(v.attribution)));
  for (const slot of ['intro', 'intro-master', 'outro', 'transition']) {
    assert.equal(videos.filter((v) => v.sourceId === slot).length, 20, `${slot} 槽位视频应为 20 条`);
  }
  assert.ok(videos.some((v) => v.title.includes('片头母版视频（1280×592）')) && videos.some((v) => v.title.includes('片尾视频')) && videos.some((v) => v.title.includes('开局转场视频')));
  // 抽样一条逐字对齐
  const sample = cat.assets.find((a) => a.id === '3d:rogue3d:hero');
  assert.ok(sample && attributionMd.includes(sample.attribution));
  assert.ok(attributionMd.includes('原创 Blender 脚本建模'));
});

test('assetforge 与数据源同步（--check 忽略 generatedAt）', () => {
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts', 'build-assetforge.mjs'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.match(r.stdout, /1455 件素材/);
});
