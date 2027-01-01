import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const index = readJson('gamespec/index.json');
const specs = Object.fromEntries(index.entries.map((e) => [e.id, readJson(`gamespec/${e.engine}/${e.slug}.json`)]));
const STAGES = ['brief', 'spec', 'kernel', 'model', 'texture', 'audio', 'video', 'assembly', 'adapt', 'export', 'gate', 'doc'];
const NODE_STATUS = ['verified', 'unverified', 'missing'];
const GATE_KINDS = ['unit', 'probe', 'budget', 'e2e', 'audit', 'example', 'manual'];
const GATE_STATUS = ['pass', 'fail', 'unknown', 'missing'];
const isSha = (s) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);

test('gamespec 基线：143 份制作档案 = 2D 123 + 3D 20', () => {
  assert.equal(index.schemaVersion, '1.0');
  assert.equal(index.counts.total, 143);
  assert.equal(index.counts.byEngine['2d'], 123);
  assert.equal(index.counts.byEngine['3d'], 20);
  assert.equal(index.entries.length, 143);
  for (const e of index.entries) {
    assert.ok(existsSync(join(ROOT, 'gamespec', e.engine, `${e.slug}.json`)), `缺档案文件：${e.id}`);
  }
  for (const [id, s] of Object.entries(specs)) {
    assert.equal(s.id, id);
    assert.equal(s.schemaVersion, '1.0');
    assert.ok(typeof s.generatedAt === 'string' && !Number.isNaN(Date.parse(s.generatedAt)), `${id} generatedAt 非法`);
  }
});

test('每份档案节点、门禁、统计结构合法且产物/证据都在磁盘上', () => {
  for (const [id, s] of Object.entries(specs)) {
    assert.ok(Array.isArray(s.nodes) && s.nodes.length > 0, `${id} 没有节点`);
    assert.ok(Array.isArray(s.gates) && s.gates.length > 0, `${id} 没有门禁`);
    assert.ok(Array.isArray(s.unverified), `${id} 缺 unverified`);
    assert.ok(Array.isArray(s.sources) && s.sources.length > 0, `${id} 缺 sources`);
    const nodeIds = new Set();
    const statusCount = { verified: 0, unverified: 0, missing: 0 };
    for (const n of s.nodes) {
      assert.ok(!nodeIds.has(n.id), `${id} 节点 id 重复：${n.id}`);
      nodeIds.add(n.id);
      assert.ok(STAGES.includes(n.stage), `${id}/${n.id} stage 非法：${n.stage}`);
      assert.ok(NODE_STATUS.includes(n.status), `${id}/${n.id} status 非法：${n.status}`);
      assert.ok(typeof n.title === 'string' && n.title.length > 0, `${id}/${n.id} 缺 title`);
      assert.ok(typeof n.tool === 'string' || n.tool === null, `${id}/${n.id} tool 类型非法`);
      assert.ok(n.model === null || typeof n.model === 'string', `${id}/${n.id} model 类型非法`);
      assert.ok(n.prompt === null || typeof n.prompt === 'string', `${id}/${n.id} prompt 类型非法`);
      assert.ok(n.seed === null || typeof n.seed === 'number' || typeof n.seed === 'string', `${id}/${n.id} seed 类型非法`);
      assert.ok(n.durationMs === null || typeof n.durationMs === 'number', `${id}/${n.id} durationMs 类型非法`);
      assert.ok(Array.isArray(n.outputs), `${id}/${n.id} outputs 非数组`);
      for (const o of n.outputs) {
        assert.ok(existsSync(join(ROOT, o.path)), `${id}/${n.id} 产物不存在：${o.path}`);
        assert.ok(typeof o.bytes === 'number' && o.bytes >= 0, `${id}/${n.id} 产物 bytes 非法：${o.path}`);
        assert.ok(isSha(o.sha256), `${id}/${n.id} 产物 sha256 非法：${o.path}`);
      }
      assert.ok(Array.isArray(n.evidence) && n.evidence.length > 0, `${id}/${n.id} 缺 evidence`);
      for (const ev of n.evidence) assert.ok(existsSync(join(ROOT, ev)), `${id}/${n.id} 证据不存在：${ev}`);
      if (n.status === 'missing') assert.equal(n.outputs.length, 0, `${id}/${n.id} 标 missing 却带产物`);
      statusCount[n.status] += 1;
    }
    for (const g of s.gates) {
      assert.ok(GATE_KINDS.includes(g.kind), `${id}/${g.id} kind 非法：${g.kind}`);
      assert.ok(GATE_STATUS.includes(g.status), `${id}/${g.id} status 非法：${g.status}`);
      assert.ok(typeof g.name === 'string' && g.name.length > 0 && typeof g.detail === 'string' && g.detail.length > 0, `${id}/${g.id} 缺 name/detail`);
      assert.ok(existsSync(join(ROOT, g.evidence)), `${id}/${g.id} 证据不存在：${g.evidence}`);
      if (g.date !== undefined) assert.match(g.date, /^\d{4}-\d{2}-\d{2}$/);
    }
    assert.equal(s.stats.nodes, s.nodes.length, `${id} stats.nodes 不一致`);
    assert.equal(s.stats.verified, statusCount.verified, `${id} stats.verified 不一致`);
    assert.equal(s.stats.unverified, statusCount.unverified, `${id} stats.unverified 不一致`);
    assert.equal(s.stats.missing, statusCount.missing, `${id} stats.missing 不一致`);
    assert.equal(s.stats.gates, s.gates.length, `${id} stats.gates 不一致`);
    assert.equal(s.stats.gatesPassed, s.gates.filter((g) => g.status === 'pass').length, `${id} stats.gatesPassed 不一致`);
    assert.equal(s.stats.gatesFailed, s.gates.filter((g) => g.status === 'fail').length, `${id} stats.gatesFailed 不一致`);
    assert.equal(s.stats.gatesFailed, 0, `${id} 存在失败门禁`);
    assert.ok(s.unverified.length >= 2, `${id} 未验证边界写得过少`);
  }
});

test('3D 档案如实汇总账本素材、出图任务、BGM 与 20 套过场视频四槽位（片头轻量/高清母版 + 片尾 + 开局转场）', () => {
  const three = Object.values(specs).filter((s) => s.engine === '3d');
  assert.equal(three.length, 20);
  const ledger = readFileSync(join(ROOT, 'engines/3d/docs/assets-ledger.csv'), 'utf8').trim().split(/\r?\n/);
  const ledgerRows = ledger.length - 1;
  const ledgerBytes = ledger
    .slice(1)
    .map((l) => Number(l.split(',')[4]))
    .reduce((a, b) => a + b, 0);
  assert.equal(three.reduce((s, x) => s + x.stats.assets, 0), ledgerRows);
  assert.equal(ledgerRows, 1243);
  assert.equal(three.reduce((s, x) => s + x.stats.assetsBytes, 0), ledgerBytes);
  assert.equal(ledgerBytes, 303277608);

  let comfyNodes = 0;
  let bgmNodes = 0;
  let modelOutputs = 0;
  const totalGates = { total: 0, pass: 0 };
  for (const s of three) {
    totalGates.total += s.gates.length;
    totalGates.pass += s.gates.filter((g) => g.status === 'pass').length;
    const comfy = s.nodes.filter((n) => n.id.includes(':comfy:'));
    const bgm = s.nodes.filter((n) => n.id.includes(':bgm:'));
    const blender = s.nodes.find((n) => n.id.endsWith(':model-blender'));
    assert.ok(blender, `${s.id} 缺 model-blender 节点`);
    assert.equal(blender.license, 'CC0-1.0');
    modelOutputs += blender.outputs.length;
    comfyNodes += comfy.length;
    bgmNodes += bgm.length;
    for (const n of comfy) {
      assert.ok(n.prompt && n.prompt.length > 10, `${n.id} 缺 promptText`);
      assert.equal(typeof n.seed, 'number', `${n.id} 缺 seed`);
      assert.equal(typeof n.durationMs, 'number', `${n.id} 缺 wallMs`);
      assert.ok(n.outputs.length >= 1, `${n.id} 没有产物`);
    }
    for (const n of bgm) {
      assert.ok(typeof n.model === 'string' && n.model.includes('acestep_v1.5_xl_turbo'), `${n.id} 缺 ACE-Step 模型`);
      assert.ok(n.note.includes('LUFS'), `${n.id} 缺母带 QC`);
      assert.equal(n.license.startsWith('MIT'), true, `${n.id} 许可应为 MIT`);
    }
    const video = s.nodes.find((n) => n.stage === 'video');
    assert.ok(video && video.status === 'verified', `${s.id} 过场视频节点应为 verified`);
    assert.ok(video.title.includes('四槽位'), `${s.id} 过场视频标题应写明四槽位：${video.title}`);
    assert.equal(video.outputs.length, 4, `${s.id} 过场视频应有 4 个产物（intro / intro-master / outro / transition）`);
    const expectedFiles = [
      ['intro.mp4', 'intro'],
      ['intro-master.mp4', 'intro-master'],
      ['outro.mp4', 'outro'],
      ['transition.mp4', 'transition'],
    ];
    expectedFiles.forEach(([file, slot], idx) => {
      assert.equal(video.outputs[idx].path, `engines/3d/apps/${s.slug}/public/assets/video/${file}`, `${s.id} 第 ${idx + 1} 个视频产物应为 ${file}`);
      assert.ok(video.outputs[idx].bytes > 300000, `${s.id} ${slot} 视频字节数异常`);
    });
    assert.ok(video.prompt && video.prompt.length > 10, `${s.id} 过场视频缺提示词`);
    assert.equal(typeof video.seed, 'number', `${s.id} 过场视频缺 seed`);
    assert.equal(typeof video.durationMs, 'number', `${s.id} 过场视频缺总耗时`);
    assert.ok(typeof video.model === 'string' && video.model.includes('wan2.2_i2v_high_noise_14B_nvfp4') && video.model.includes('wan2.2_i2v_low_noise_14B_nvfp4'), `${s.id} 过场视频缺 Wan2.2 A14B 模型`);
    assert.ok(video.license.includes('Apache-2.0') && video.license.includes('CC BY 4.0'), `${s.id} 过场视频许可应说明上游 Apache-2.0 与对外 CC BY 4.0`);
    for (const file of ['intro.mp4', 'intro-master.mp4', 'outro.mp4', 'transition.mp4']) {
      assert.ok(video.evidence.includes(`engines/3d/apps/${s.slug}/public/assets/video/${file}`), `${s.id} 过场视频证据缺成片 ${file}`);
    }
    for (const strip of ['strip', 'master-strip', 'outro-strip', 'transition-strip']) {
      assert.ok(video.evidence.some((e) => e.includes('2026-12-31-video-qc/') && e.endsWith(`${s.slug}-${strip}.jpg`)), `${s.id} 过场视频证据缺 5 帧拼版 ${strip}`);
    }
    assert.equal(video.evidence.filter((e) => e.includes('assets-src/video/jobs/')).length, 4, `${s.id} 过场视频应附 4 条 ComfyUI job 证据`);
    assert.ok(video.note.includes('过场视频四槽位全部入库') && video.note.includes('片头（fast 轻量档）') && video.note.includes('片头（master 高清母版档）') && video.note.includes('片尾') && video.note.includes('开局转场') && video.note.includes('AI 目检') && video.note.includes('未做人工审美评审'), `${s.id} 视频节点 note 未写清四槽位与边界`);
    assert.ok(s.unverified.some((u) => u.includes('过场视频四槽位') && u.includes('fast 轻量档') && u.includes('master 高清母版档') && u.includes('未做人工审美评审') && u.includes('真机音频 / 自动播放实测')), `${s.id} 未如实声明过场视频档位与未验证边界`);
    const videoGates = [
      ['video-qc', '2026-12-31-video-qc-report.json', '832×384'],
      ['video-qc-master', '2026-12-31-video-qc-master-report.json', '1280×592'],
      ['video-qc-outro', '2026-12-31-video-qc-outro-report.json', '832×384'],
      ['video-qc-transition', '2026-12-31-video-qc-transition-report.json', '832×384'],
    ];
    for (const [id, reportFile, dims] of videoGates) {
      const gate = s.gates.find((g) => g.id === id);
      assert.ok(gate && gate.status === 'pass' && gate.evidence === `engines/3d/docs/probes/${reportFile}`, `${s.id} 缺 ${id} 自动质检门禁`);
      assert.ok(gate.detail.includes(dims) && gate.detail.includes('SSIM') && gate.detail.includes('冻帧 0') && gate.detail.includes('黑场 0') && gate.detail.includes('AI 目检通过'), `${s.id} ${id} 门禁详情不完整：${gate.detail}`);
    }
    assert.ok(s.licenseSummary.models.some((m) => m.token.includes('wan2.2_i2v_high_noise_14B_nvfp4') && m.decision === 'approved'), `${s.id} 许可汇总缺 Wan2.2 I2V 模型`);
    assert.ok(s.unverified.some((u) => u.includes('真机')), `${s.id} 未声明真机未实测`);
    for (const g of s.gates) {
      if (g.kind === 'probe' || g.kind === 'budget') assert.equal(g.status, 'pass', `${s.id}/${g.id} 应通过`);
    }
    for (const id of ['smoke', 'pwa', 'adapt', 'budget']) {
      const gate = s.gates.find((g) => g.id === id);
      assert.ok(gate && gate.status === 'pass', `${s.id} 缺 ${id} 门禁（旧探测报告门禁不得在重构中丢失）`);
    }
    const unit = s.gates.find((g) => g.id === 'unit');
    assert.ok(unit && unit.status === 'unknown', `${s.id} 单测门禁应如实为 unknown（未逐模板重放）`);
    assert.ok(!/undefined/.test(s.gates.map((g) => g.detail).join(' ')), `${s.id} 门禁详情出现 undefined`);
    for (const m of s.licenseSummary.models) assert.equal(m.decision, 'approved', `${s.id} 出现未批准模型：${m.token}`);
  }
  assert.equal(comfyNodes, 199);
  assert.equal(bgmNodes, 55);
  assert.equal(totalGates.total, 201, '3D 档案门禁总数应为 201（10 × 20 + 1 份 levels-verify）');
  assert.equal(totalGates.pass, 181, '3D 档案门禁通过数应为 181（不含 20 个如实标 unknown 的 unit）');
  const blenderTotal = three.reduce((a, s) => a + (s.nodes.find((n) => n.id.endsWith(':model-blender'))?.outputs.length ?? 0), 0);
  assert.equal(blenderTotal, 349);
  assert.equal(modelOutputs, 349);
});

test('2D 档案：L0 主视觉 123/123 + L2 底纹 89 + L1 BGM 123 全部 verified（上游模型全部 approved、对外 CC BY 4.0）', () => {
  const two = Object.values(specs).filter((s) => s.engine === '2d');
  assert.equal(two.length, 123);
  let textureCount = 0;
  for (const s of two) {
    const tex = s.nodes.find((n) => n.id.endsWith(':ai-texture'));
    assert.equal(s.stats.assets, tex ? 3 : 2, `${s.id} 应有 ${tex ? 3 : 2} 件素材（keyart${tex ? ' + L2 底纹' : ''} + 复用 BGM）`);
    assert.equal(s.stats.nodes, tex ? 8 : 7, `${s.id} 应有 ${tex ? 8 : 7} 个节点（含 audio-bgm${tex ? ' 与 ai-texture' : ''}）`);
    const ai = s.nodes.find((n) => n.id.endsWith(':ai-assets'));
    assert.ok(ai && ai.status === 'verified', `${s.id} AI 主视觉节点应为 verified`);
    assert.equal(ai.license, 'Apache-2.0');
    assert.equal(ai.outputs.length, 1);
    assert.equal(ai.outputs[0].path, `library/2d/${s.slug}/keyart.webp`);
    if (tex) {
      textureCount += 1;
      assert.equal(tex.status, 'verified', `${s.id} L2 底纹节点应为 verified`);
      assert.equal(tex.license, 'Apache-2.0');
      assert.equal(tex.outputs[0].path, `library/2d/${s.slug}/texture.webp`);
      assert.ok(tex.outputs[0].bytes <= 80000, `${s.id} L2 底纹超出预算`);
    } else {
      assert.equal(s.category.id, 'puzzle', `${s.id} 只有 puzzle（网格拼图）品类按 L2 计划不加底纹`);
    }
    const bgm = s.nodes.find((n) => n.stage === 'audio');
    assert.ok(bgm && bgm.id.endsWith(':audio-bgm') && bgm.status === 'verified', `${s.id} L1 BGM 节点应为 verified`);
    assert.ok(bgm.outputs.length === 1 || bgm.outputs.length === 2, `${s.id} BGM 输出应为源文件（+ 2D 循环母带）`);
    assert.ok(bgm.outputs[0].path.startsWith('engines/3d/apps/') && bgm.outputs[0].path.endsWith('.mp3'), `${s.id} BGM 应复用 3D 已入库曲目`);
    if (bgm.outputs.length === 2) {
      assert.ok(bgm.outputs[1].path.startsWith('library/2d/bgm-loops/') && bgm.outputs[1].path.endsWith('.mp3'), `${s.id} 第二输出应为 2D 无缝循环母带`);
      assert.ok(bgm.note.includes('2D 专属无缝循环母带') && bgm.note.includes('署名已注明改动'), `${s.id} 应说明 2D 循环母带派生与改动署名`);
    } else {
      assert.ok(bgm.note.includes('源曲循环首尾能量差 ≤6 dB'), `${s.id} 未派生母带时应说明沿用源文件的原因`);
    }
    assert.ok(bgm.note.includes('跨引擎复用') && bgm.note.includes('未人工听审'), `${s.id} BGM 节点应如实说明复用与未听审`);
    const aiBgm = Boolean(bgm.model);
    assert.equal(s.licenseSummary.models.length, aiBgm ? 7 : 3, `${s.id} 上游模型 token 数应为 7（AI BGM）或 3（程序化 BGM）`);
    for (const m of s.licenseSummary.models) {
      assert.equal(m.decision, 'approved', `${s.id} 出现未批准模型：${m.token}`);
      assert.ok(['Apache-2.0', 'MIT'].includes(m.license), `${s.id} 模型许可非零附加条件：${m.token}`);
    }
    assert.equal(s.licenseSummary.models.filter((m) => m.license === 'MIT').length, aiBgm ? 2 : 0, `${s.id} ACE-Step MIT token 数不符`);
    assert.equal(s.licenseSummary.models.filter((m) => m.license === 'Apache-2.0').length, aiBgm ? 5 : 3, `${s.id} Apache-2.0 token 数不符`);
    assert.ok(s.licenseSummary.code === 'MIT');
    assert.ok(s.licenseSummary.assets.includes('CC BY 4.0'), `${s.id} 未写明对外 CC BY 4.0`);
    assert.ok(s.licenseSummary.assets.includes('跨引擎复用'), `${s.id} 许可说明未写明 BGM 跨引擎复用`);
    const unv = s.unverified.join('\n');
    assert.ok(unv.includes('L0 主视觉已接入'), `${s.id} 未声明 L0 已接入`);
    assert.ok(unv.includes('L1 循环 BGM 已通过跨引擎复用'), `${s.id} 未声明 L1 BGM 复用已接入`);
    assert.ok(unv.includes('L2 装饰底纹'), `${s.id} 未声明 L2 底纹状态`);
    if (tex) assert.ok(unv.includes('已生成并接入 rich 档位'), `${s.id} 未声明 L2 已接入 rich`);
    assert.ok(s.unverified.some((u) => u.includes('真机')), `${s.id} 未声明真机未测`);
    assert.ok(s.nodes.some((n) => n.stage === 'kernel' && n.status === 'verified'), `${s.id} 缺内核节点`);
    assert.ok(s.nodes.some((n) => n.stage === 'export' && n.status === 'verified'), `${s.id} 缺导出节点`);
  }
  assert.equal(textureCount, 89, 'L2 底纹应覆盖 89 个模板（5 品类）');
  assert.equal(two.reduce((n, s) => n + s.stats.nodes, 0), 950, '2D 节点总数应为 950（123 × 7 + 89 底纹节点）');
  assert.equal(new Set(two.map((s) => s.nodes.find((n) => n.stage === 'audio').outputs[0].path)).size, 51, '2D 复用的 3D BGM 唯一文件数应为 51');
});

test('gamespec 与数据源同步（--check 忽略 generatedAt）', () => {
  const r = spawnSync(process.execPath, [join(ROOT, 'scripts', 'build-gamespec.mjs'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr || r.stdout);
  assert.match(r.stdout, /143 份制作档案/);
});
