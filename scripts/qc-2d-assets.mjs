#!/usr/bin/env node
/**
 * SpecForge · 2D 素材 AI 客观 QC（P3）
 * 图像：123 keyart + 123 keyart-sm + 89 texture —— 尺寸、字节预算、亮度范围 / 饱和度（signalstats）核验，防空白 / 损坏图。
 * BGM：51 首被 2D 复用的 3D 已入库曲目 —— 解码、时长、采样率、码率、峰值、RMS、DC offset、循环首尾 0.5s RMS 差（客观无缝性）。
 * 说明：无人工听审 / 人工审美评审；以 AI 侧客观信号指标 + AI 视觉抽检（contact sheet）作为验收依据。
 *
 * 用法：npm run qc:2d
 * 产物：docs/probes/2026-12-31-2d-image-qc.json、docs/probes/2026-12-31-2d-bgm-qc.json
 */
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PROBES = join(ROOT, 'docs', 'probes');
const catalog = JSON.parse(readFileSync(join(ROOT, 'catalog', 'catalog.json'), 'utf8'));
const assetforge = JSON.parse(readFileSync(join(ROOT, 'assetforge', 'catalog.json'), 'utf8'));
const bgmMap = JSON.parse(readFileSync(join(ROOT, 'library', '2d', 'bgm-map.json'), 'utf8'));
const bgmLoopManifest = existsSync(join(ROOT, 'library', '2d', 'bgm-loop-manifest.json')) ? JSON.parse(readFileSync(join(ROOT, 'library', '2d', 'bgm-loop-manifest.json'), 'utf8')) : null;
const bgmLoopById = new Map((bgmLoopManifest?.entries ?? []).map((e) => [e.bgmId, e]));
const entries = catalog.entries.filter((e) => e.engine === '2d');

const num = (re, text, fallback = null) => {
  const m = re.exec(text);
  return m ? Number(m[1]) : fallback;
};

function ffprobeDims(abs) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', abs], { encoding: 'utf8' });
  if (r.status !== 0) return null;
  const [w, h] = (r.stdout.trim().split(',') || []).map(Number);
  return w && h ? { width: w, height: h } : null;
}

function imageStats(abs) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', abs, '-vf', 'signalstats,metadata=print:file=-', '-frames:v', '1', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
  const out = `${r.stdout || ''}`;
  if (r.status !== 0 || !out.includes('YAVG')) return null;
  return {
    yavg: num(/lavfi\.signalstats\.YAVG=([\d.]+)/, out),
    ymin: num(/lavfi\.signalstats\.YMIN=([\d.]+)/, out),
    ymax: num(/lavfi\.signalstats\.YMAX=([\d.]+)/, out),
    satavg: num(/lavfi\.signalstats\.SATAVG=([\d.]+)/, out),
    hueavg: null,
  };
}

function imageQc() {
  const items = [];
  const failures = [];
  const warnings = [];
  const push = (slug, type, rel, expectSize, budget) => {
    const abs = join(ROOT, rel);
    if (!existsSync(abs)) {
      failures.push(`${slug}:${type} 文件缺失 ${rel}`);
      return;
    }
    const bytes = statSync(abs).size;
    const dims = ffprobeDims(abs);
    const rec = { slug, type, file: rel, bytes, expected: expectSize, budget, ...(dims ?? { width: 0, height: 0 }) };
    if (!dims) failures.push(`${slug}:${type} 无法读取尺寸`);
    else if (dims.width !== expectSize || dims.height !== expectSize) failures.push(`${slug}:${type} 尺寸 ${dims.width}x${dims.height} ≠ ${expectSize}x${expectSize}`);
    if (bytes > budget) failures.push(`${slug}:${type} ${bytes} B 超预算 ${budget} B`);
    if (type !== 'keyart-sm') {
      const st = imageStats(abs);
      if (!st) failures.push(`${slug}:${type} signalstats 读取失败`);
      else {
        rec.yavg = +st.yavg.toFixed(1);
        rec.yrange = +(st.ymax - st.ymin).toFixed(1);
        rec.satavg = +st.satavg.toFixed(1);
        // 空白 / 损坏图检测：亮度范围过窄（纯色）或极端过暗
        if (st.ymax - st.ymin < (type === 'texture' ? 5 : 25)) failures.push(`${slug}:${type} 画面近乎纯色（亮度范围 ${(st.ymax - st.ymin).toFixed(1)}）`);
        if (st.yavg < 12 && type !== 'arcade') warnings.push(`${slug}:${type} 平均亮度偏低（YAVG ${st.yavg.toFixed(1)}）`);
      }
    }
    items.push(rec);
  };
  for (const e of entries) {
    push(e.slug, 'keyart', `library/2d/${e.slug}/keyart.webp`, 1024, 260000);
    push(e.slug, 'keyart-sm', `library/2d/${e.slug}/keyart-sm.webp`, 256, 60000);
    if (e.category.id !== 'puzzle') push(e.slug, 'texture', `library/2d/${e.slug}/texture.webp`, 512, 80000);
  }
  const byType = {};
  for (const it of items) {
    const t = (byType[it.type] ??= { n: 0, bytes: 0, minYRange: Infinity, maxYRange: 0, minSat: Infinity, maxSat: 0 });
    t.n += 1;
    t.bytes += it.bytes;
    if (it.yrange !== undefined) {
      t.minYRange = Math.min(t.minYRange, it.yrange);
      t.maxYRange = Math.max(t.maxYRange, it.yrange);
      t.minSat = Math.min(t.minSat, it.satavg);
      t.maxSat = Math.max(t.maxSat, it.satavg);
    }
  }
  for (const t of Object.values(byType)) {
    if (!Number.isFinite(t.minYRange)) {
      delete t.minYRange; delete t.maxYRange; delete t.minSat; delete t.maxSat;
    }
    t.mb = +(t.bytes / 1024 / 1024).toFixed(2);
  }
  const report = {
    schemaVersion: '1.0',
    generatedAt: new Date().toISOString(),
    generatedBy: 'scripts/qc-2d-assets.mjs（npm run qc:2d）',
    engine: '2d',
    scope: '123 keyart(1024) + 123 keyart-sm(256) + 89 texture(512)',
    method: 'ffprobe 尺寸 + ffmpeg signalstats（YAVG/YMIN/YMAX/SATAVG）防纯色与损坏；无人工审美评审，AI 已用 128px contact sheet 抽检画面内容',
    counts: { images: items.length, failures: failures.length, warnings: warnings.length, byType },
    checks: {
      size1024: true,
      size256: true,
      size512: true,
      budgetKeyart: 260000,
      budgetSmall: 60000,
      budgetTexture: 80000,
      minYRangeKeyart: 25,
      minYRangeTexture: 5,
    },
    failures,
    warnings: warnings.slice(0, 30),
    items,
  };
  writeFileSync(join(PROBES, '2026-12-31-2d-image-qc.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  return report;
}

function audioStats(abs, startSec = null, durSec = null) {
  const args = ['-hide_banner', '-nostats', ...(startSec !== null ? ['-ss', String(startSec), '-t', String(durSec)] : []), '-i', abs, '-af', 'astats', '-f', 'null', '-'];
  const r = spawnSync('ffmpeg', args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  const text = r.stderr || '';
  if (r.status !== 0) return null;
  const tail = text.slice(text.lastIndexOf('Overall'));
  const db = (m) => (m ? (m[1] === '-inf' ? -Infinity : Number(m[1])) : null);
  return {
    dc: num(/DC offset:\s*(-?[\d.]+)/, tail),
    peak: db(/Peak level dB:\s*(-?[\d.]+|-inf)/.exec(tail)),
    rms: db(/RMS level dB:\s*(-?[\d.]+|-inf)/.exec(tail)),
  };
}

function probeAudio(abs) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,bit_rate:stream=sample_rate,channels,codec_name', '-of', 'json', abs], { encoding: 'utf8' });
  if (r.status !== 0) return null;
  try {
    const j = JSON.parse(r.stdout);
    const s = j.streams?.[0] ?? {};
    return {
      duration: Number(j.format?.duration),
      bitRate: Number(j.format?.bit_rate),
      sampleRate: Number(s.sample_rate),
      channels: Number(s.channels),
      codec: s.codec_name,
    };
  } catch {
    return null;
  }
}

/** 解码成 48k 立体声 f32 PCM 后测循环点跳变比：边界相邻样本差 / 局部 50ms 平均相邻样本差（越小越平滑）。 */
function pcmBoundaryJumpRatio(abs) {
  try {
    const b = execFileSync('ffmpeg', ['-v', 'error', '-i', abs, '-f', 'f32le', '-ac', '2', '-ar', '48000', '-'], { maxBuffer: 1 << 30 });
    const s = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    const frames = Math.floor(s.length / 2);
    const sr = 48000;
    const win = Math.floor(sr * 0.05);
    if (frames < sr * 0.2) return null;
    let sumPrev = 0;
    let sumNext = 0;
    for (let k = 1; k <= win; k++) {
      for (let c = 0; c < 2; c++) {
        sumPrev += Math.abs(s[(frames - k) * 2 + c] - s[(frames - k - 1) * 2 + c]);
        sumNext += Math.abs(s[k * 2 + c] - s[(k - 1) * 2 + c]);
      }
    }
    const avgLocal = (sumPrev + sumNext) / (2 * win * 2);
    if (avgLocal <= 0) return null;
    let seam = 0;
    for (let c = 0; c < 2; c++) seam += Math.abs(s[c] - s[(frames - 1) * 2 + c]) / 2;
    return +(seam / avgLocal).toFixed(2);
  } catch {
    return null;
  }
}

function bgmQc() {
  const unique = new Map();
  for (const m of bgmMap.mappings) if (!unique.has(m.bgmId)) unique.set(m.bgmId, m);
  const items = [];
  const failures = [];
  const warnings = [];
  for (const [bgmId, m] of unique) {
    const asset = assetforge.assets.find((a) => a.id === bgmId);
    if (!asset || !existsSync(join(ROOT, asset.file))) {
      failures.push(`${bgmId}: 素材库中找不到文件`);
      continue;
    }
    const loop = asset.loop2d ?? null;
    const runtimeRel = loop ? loop.file : asset.file;
    const abs = join(ROOT, runtimeRel);
    if (!existsSync(abs)) {
      failures.push(`${bgmId}: 运行时文件缺失 ${runtimeRel}`);
      continue;
    }
    const runtimeBuf = readFileSync(abs);
    const runtimeSha = createHash('sha256').update(runtimeBuf).digest('hex');
    if (loop) {
      if (runtimeBuf.length !== loop.bytes) failures.push(`${bgmId}: 循环母带字节数 ${runtimeBuf.length} ≠ 目录声明 ${loop.bytes}`);
      if (runtimeSha !== loop.sha256) failures.push(`${bgmId}: 循环母带 sha256 与目录声明不符`);
      const srcAbs = join(ROOT, asset.file);
      if (!existsSync(srcAbs) || createHash('sha256').update(readFileSync(srcAbs)).digest('hex') !== loop.sourceSha256) failures.push(`${bgmId}: 3D 源文件已变化，2D 循环母带需重建`);
    } else if (runtimeBuf.length !== asset.bytes || runtimeSha !== asset.sha256) {
      failures.push(`${bgmId}: 源 BGM 字节 / sha256 与素材库目录不符`);
    }
    const meta = probeAudio(abs);
    if (!meta) {
      failures.push(`${bgmId}: ffprobe 解码失败`);
      continue;
    }
    const whole = audioStats(abs);
    const head = audioStats(abs, 0, 0.5);
    const tail = audioStats(abs, Math.max(0, meta.duration - 0.5), 0.5);
    const headRms = head?.rms;
    const tailRms = tail?.rms;
    const finitePair = Number.isFinite(headRms) && Number.isFinite(tailRms);
    const jump = pcmBoundaryJumpRatio(abs);
    const manifestEntry = bgmLoopById.get(bgmId);
    const rec = {
      bgmId,
      sourceId: m.sourceId,
      origin: m.origin,
      license: m.license,
      runtimeMaster: loop ? 'loop2d' : 'source',
      file: runtimeRel,
      bytes: runtimeBuf.length,
      sha256: runtimeSha,
      sourceFile: asset.file,
      sourceBytes: asset.bytes,
      sourceSeamDiffDb: manifestEntry?.sourceMetrics?.seamDiffDb ?? null,
      sourceBitRate: manifestEntry?.sourceBitRate ?? null,
      loop: loop ? { crossfadeSec: loop.crossfadeSec, trimStartSec: loop.trimStartSec, trimEndSec: loop.trimEndSec, durationSec: loop.durationSec, method: loop.method } : null,
      reusedBy2d: bgmMap.mappings.filter((x) => x.bgmId === bgmId).map((x) => x.slug),
      ...meta,
      peakDb: whole?.peak,
      rmsDb: whole?.rms,
      dcOffset: whole?.dc,
      headRmsDb: Number.isFinite(headRms) ? headRms : null,
      tailRmsDb: Number.isFinite(tailRms) ? tailRms : null,
      tailSilent: tailRms === -Infinity,
      seamDiffDb: finitePair ? +Math.abs(headRms - tailRms).toFixed(2) : null,
      boundaryJumpRatio: jump,
    };
    if (!whole || whole.peak == null || whole.rms == null) failures.push(`${bgmId}: astats 读取失败`);
    else {
      if (!(meta.duration >= 20 && meta.duration <= 120)) failures.push(`${bgmId}: 时长 ${meta.duration}s 不在 20–120s`);
      if (!(meta.sampleRate >= 44100)) failures.push(`${bgmId}: 采样率 ${meta.sampleRate} < 44.1kHz`);
      if (!(meta.bitRate >= 128000)) warnings.push(`${bgmId}: 运行时文件码率 ${meta.bitRate} bps < 128k`);
      if (!(meta.bitRate >= 96000)) failures.push(`${bgmId}: 码率 ${meta.bitRate} < 96kbps`);
      if (!(meta.channels === 1 || meta.channels === 2)) failures.push(`${bgmId}: 声道数 ${meta.channels} 异常`);
      if (whole.peak > -0.05) failures.push(`${bgmId}: 峰值 ${whole.peak} dBFS 贴近 0，疑似削波`);
      if (whole.rms < -40) failures.push(`${bgmId}: 整体 RMS ${whole.rms} dB 过低（疑似静音）`);
      if (whole.rms > -8) warnings.push(`${bgmId}: 整体 RMS ${whole.rms} dB 偏高`);
      if (whole.dc != null && Math.abs(whole.dc) > 0.02) failures.push(`${bgmId}: DC offset ${whole.dc} 超 0.02`);
      if (rec.tailSilent) warnings.push(`${bgmId}: 末尾 0.5s 为数字静音（尾段静音，循环衔接有能量落差）`);
      if (rec.seamDiffDb != null && rec.seamDiffDb > 6) warnings.push(`${bgmId}: 循环首尾 0.5s RMS 差 ${rec.seamDiffDb} dB（>6 dB）`);
      if (jump == null) failures.push(`${bgmId}: 循环点 PCM 跳变比读取失败`);
      else if (jump > 6) failures.push(`${bgmId}: 循环点 PCM 跳变比 ${jump} > 6（边界可能有爆音）`);
    }
    items.push(rec);
  }
  const vals = (k) => items.map((x) => x[k]).filter((v) => typeof v === 'number' && Number.isFinite(v));
  const stat = (arr) => arr.length ? { min: +Math.min(...arr).toFixed(2), max: +Math.max(...arr).toFixed(2), mean: +(arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2) } : null;
  const loopCount = items.filter((x) => x.runtimeMaster === 'loop2d').length;
  const report = {
    schemaVersion: '1.0',
    generatedAt: new Date().toISOString(),
    generatedBy: 'scripts/qc-2d-assets.mjs（npm run qc:2d）',
    scope: `51 首被 2D 复用的 3D 已入库 BGM 的 2D 运行时文件（${loopCount} 首 2D 专属无缝循环母带 + ${items.length - loopCount} 首源文件，覆盖 123 个 2D 模板）`,
    method: 'ffprobe（时长/码率/采样率/声道）+ ffmpeg astats（Overall 峰值/RMS/DC offset；首尾各 0.5s RMS 差作循环能量连续性指标）+ PCM 解码（循环点相邻样本跳变比 boundaryJumpRatio）；循环母带另校验 sha256 / 字节数 / 3D 源文件哈希',
    caveat: '未做人工听审；seamDiffDb 与 boundaryJumpRatio 为客观信号指标，不等同于听感评价；循环母带为 AI 派生（裁淡入淡出 + 等功率交叠 + 4ms 首尾微坡），非重新作曲',
    counts: {
      tracks: items.length,
      ai: items.filter((x) => x.origin === 'ai').length,
      procedural: items.filter((x) => x.origin === 'procedural').length,
      runtimeLoopMasters: loopCount,
      runtimeSourceFiles: items.length - loopCount,
      sourceSeamWarningsBefore: (bgmLoopManifest?.counts?.loopMasters ?? 0),
      failures: failures.length,
      seamWarnings: items.filter((x) => (x.seamDiffDb ?? 0) > 6 || x.tailSilent).length,
      tailSilent: items.filter((x) => x.tailSilent).length,
      totalBytes: items.reduce((s, x) => s + x.bytes, 0),
      totalSourceBytes: items.reduce((s, x) => s + x.sourceBytes, 0),
    },
    thresholds: {
      durationSec: [20, 120],
      sampleRateMin: 44100,
      bitRateFailMin: 96000,
      bitRateWarnMin: 128000,
      peakMaxDb: -0.05,
      rmsMinDb: -40,
      rmsMaxWarnDb: -8,
      dcOffsetAbsMax: 0.02,
      seamWarnDb: 6,
      boundaryJumpFailMax: 6,
    },
    summary: {
      durationSec: stat(vals('duration')),
      bitRate: stat(vals('bitRate')),
      peakDb: stat(vals('peakDb')),
      rmsDb: stat(vals('rmsDb')),
      dcOffset: stat(vals('dcOffset')),
      seamDiffDb: stat(vals('seamDiffDb')),
      boundaryJumpRatio: stat(vals('boundaryJumpRatio')),
      sourceSeamDiffDb: stat(vals('sourceSeamDiffDb')),
    },
    failures,
    warnings: warnings.slice(0, 60),
    items,
  };
  writeFileSync(join(PROBES, '2026-12-31-2d-bgm-qc.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  return report;
}

mkdirSync(PROBES, { recursive: true });
const t0 = Date.now();
console.log('[qc-2d] 图像 QC：335 张（keyart 123 + small 123 + texture 89）…');
const img = imageQc();
console.log(`[qc-2d] 图像完成：${img.counts.images} 张 · failures=${img.counts.failures} · warnings=${img.counts.warnings} · ${(Date.now() - t0) / 1000}s`);
for (const [k, v] of Object.entries(img.counts.byType)) console.log(`  - ${k}: ${v.n} 张 / ${v.mb} MB` + (v.minYRange !== undefined ? ` · 亮度范围 ${v.minYRange}–${v.maxYRange} · 饱和度均值 ${v.minSat}–${v.maxSat}` : ' · 仅尺寸/预算核验'));
const t1 = Date.now();
console.log('[qc-2d] BGM QC：51 首（解码 + astats + 首尾 0.5s 循环指标）…');
const bgm = bgmQc();
console.log(`[qc-2d] BGM 完成：${bgm.counts.tracks} 首（AI ${bgm.counts.ai} / 程序化 ${bgm.counts.procedural}）· failures=${bgm.counts.failures} · seamWarnings=${bgm.counts.seamWarnings} · ${(Date.now() - t1) / 1000}s`);
console.log(`  RMS ${bgm.summary.rmsDb?.min}…${bgm.summary.rmsDb?.max} dB · Peak ${bgm.summary.peakDb?.min}…${bgm.summary.peakDb?.max} dBFS · 循环首尾 RMS 差中位附近 ${bgm.summary.seamDiffDb?.mean} dB`);
if (img.failures.length) console.error('图像失败：', img.failures.slice(0, 10));
if (bgm.failures.length) console.error('BGM 失败：', bgm.failures.slice(0, 10));
if (img.failures.length || bgm.failures.length) process.exitCode = 1;
