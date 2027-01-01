#!/usr/bin/env node
/**
 * 2D 专属无缝循环 BGM 母带（派生层，不改 3D 源文件）。
 *
 * 背景：2D L1 跨引擎复用 3D 已入库 BGM（文件只保留一份）。客观 QC 发现其中 37 首
 * 是「淡入 / 淡出」型或尾段数字静音（rhythm3d 3 首 112 kbps），直接 <audio loop>
 * 会在循环点出现能量回落。3D 端正在使用原始母带，不能原地重编码；因此为 2D 运行时
 * 派生一套独立母带放到 library/2d/bgm-loops/：
 *   1) 100ms 帧能量包络，阈值 = 中位帧能量 − 6 dB，裁掉首尾淡入 / 淡出与静音；
 *   2) 2.0s 等功率（sin/cos）交叠：输出去掉头部 X，把尾部 X 与开头 X 交叠，
 *      输出末尾样本 ≈ 开头前一个样本，循环点连续且能量不回落；
 *   3) 峰值 > -0.5 dBFS 时整体线性降增益，48 kHz / 立体声 / MP3 160 kbps CBR 重编码；
 *   4) 写入 ID3 署名（SpecForge Contributors / CC BY 4.0 / 衍生说明）。
 *
 * 输出：
 *   library/2d/bgm-loops/<sourceId>.mp3   37 首 2D 循环母带
 *   library/2d/bgm-loop-manifest.json     清单（源哈希、裁切 / 交叠参数、派生指标）
 *
 * 用法：
 *   node scripts/build-2d-bgm-loops.mjs           生成 / 覆盖母带与清单
 *   node scripts/build-2d-bgm-loops.mjs --check   校验清单、文件、哈希与覆盖完整
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AF = JSON.parse(fs.readFileSync(path.join(ROOT, 'assetforge', 'catalog.json'), 'utf8'));
const BGM_MAP = JSON.parse(fs.readFileSync(path.join(ROOT, 'library', '2d', 'bgm-map.json'), 'utf8'));
const OUT_DIR = path.join(ROOT, 'library', '2d', 'bgm-loops');
const MANIFEST = path.join(ROOT, 'library', '2d', 'bgm-loop-manifest.json');
const checkMode = process.argv.includes('--check');

const SR = 48000;
const CH = 2;
const BITRATE = 160000;
const FRAME_SEC = 0.1;
const TRIM_BELOW_MEDIAN_DB = 6;
const CROSSFADE_SEC = 2.0;
const PEAK_LIMIT = 0.94; // -0.54 dBFS，给 MP3 编码留峰值余量
const EDGE_FADE_SEC = 0.004; // 首尾 4ms 抗边缘毛刺微坡
const SOURCE_SEAM_WARN_DB = 6;
const SOURCE_BITRATE_MIN = 128000;

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const round = (v, n = 2) => (Number.isFinite(v) ? Number(v.toFixed(n)) : null);
const db = (x) => (x > 0 ? 10 * Math.log10(x) : -Infinity);

function ffprobeBitRate(file) {
  const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=bit_rate', '-of', 'default=nw=1:nk=1', file], { encoding: 'utf8' }).trim();
  return Number(out) || 0;
}

function decodePcm(file) {
  const b = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', String(CH), '-ar', String(SR), '-'], { maxBuffer: 1 << 30 });
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}

function rmsPower(s, from, to) {
  let sum = 0;
  let cnt = 0;
  for (let i = from; i < to; i++) {
    const a = s[i * CH];
    const b = s[i * CH + 1];
    sum += a * a + b * b;
    cnt += 2;
  }
  return cnt ? sum / cnt : 0;
}

function peakLinear(s) {
  let p = 0;
  for (let i = 0; i < s.length; i++) {
    const a = Math.abs(s[i]);
    if (a > p) p = a;
  }
  return p;
}

/** 边界跳变比：循环点相邻样本差 / 循环点前后 50ms 的平均相邻样本差（越小越平滑）。 */
function boundaryJumpRatio(s) {
  const frames = Math.floor(s.length / CH);
  if (frames < SR * 0.2) return Infinity;
  let sumPrev = 0;
  let sumNext = 0;
  let n = 0;
  const win = Math.floor(SR * 0.05);
  for (let k = 1; k <= win; k++) {
    for (let c = 0; c < CH; c++) {
      // 末尾内部相邻差
      const a = s[(frames - k - 1) * CH + c];
      const b = s[(frames - k) * CH + c];
      sumPrev += Math.abs(b - a);
      // 开头内部相邻差
      const x = s[(k - 1) * CH + c];
      const y = s[k * CH + c];
      sumNext += Math.abs(y - x);
    }
    n++;
  }
  const avgLocal = (sumPrev + sumNext) / (2 * win * CH);
  if (avgLocal <= 0) return Infinity;
  let seam = 0;
  for (let c = 0; c < CH; c++) {
    seam += Math.abs(s[c] - s[(frames - 1) * CH + c]) / CH;
  }
  return seam / avgLocal;
}

function measure(s) {
  const frames = Math.floor(s.length / CH);
  const half = Math.floor(SR * 0.5);
  const head = db(rmsPower(s, 0, half));
  const tail = db(rmsPower(s, frames - half, frames));
  const whole = db(rmsPower(s, 0, frames));
  const peak = 20 * Math.log10(peakLinear(s) + 1e-12);
  const headF = Number.isFinite(head) ? head : null;
  const tailF = Number.isFinite(tail) ? tail : null;
  return {
    headRmsDb: round(headF),
    tailRmsDb: round(tailF),
    seamDiffDb: headF != null && tailF != null ? round(Math.abs(headF - tailF)) : null,
    rmsDb: round(Number.isFinite(whole) ? whole : null),
    peakDb: round(peak),
    boundaryJumpRatio: round(boundaryJumpRatio(s), 2),
  };
}

function trimBounds(s) {
  const frames = Math.floor(s.length / CH);
  const frameLen = Math.floor(SR * FRAME_SEC);
  const count = Math.floor(frames / frameLen);
  const levels = [];
  for (let f = 0; f < count; f++) levels.push(db(rmsPower(s, f * frameLen, (f + 1) * frameLen)));
  const finite = levels.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  const median = finite[Math.floor(finite.length / 2)];
  const threshold = median - TRIM_BELOW_MEDIAN_DB;
  let first = 0;
  while (first < count && !(levels[first] >= threshold)) first++;
  let last = count - 1;
  while (last > first && !(levels[last] >= threshold)) last--;
  // 至少保留 20s，避免异常包络把曲子裁没
  if (last <= first || (last - first + 1) * FRAME_SEC < 20) {
    return { start: 0, end: frames, medianDb: round(median), thresholdDb: round(threshold), frames: count, first: 0, last: count - 1 };
  }
  // 裁到帧边界，并各留 50ms 余量避免切到阈值边缘
  const pad = Math.floor(SR * 0.05);
  const start = Math.max(0, first * frameLen - pad);
  const end = Math.min(frames, (last + 1) * frameLen + pad);
  return { start, end, medianDb: round(median), thresholdDb: round(threshold), frames: count, first, last };
}

/** 在候选交叠长度里挑循环点（T[X] 前后各 0.5s 能量最接近）最稳的一个，平手时取更接近 2.0s 的。 */
function chooseCrossfade(start, N) {
  const maxX = Math.floor((N - SR * 10) / 2);
  const cands = [];
  for (let sec = 1.0; sec <= 4.0 + 1e-9; sec += 0.25) cands.push(Math.floor(sec * SR));
  let best = null;
  for (const X of cands) {
    if (X > maxX || X < SR * 0.5) continue;
    const a = rmsPowerRange(start + X - SR * 0.5, start + X);
    const b = rmsPowerRange(start + X, start + X + SR * 0.5);
    const diff = Math.abs(db(a) - db(b));
    const score = diff + Math.abs(X / SR - CROSSFADE_SEC) * 0.05;
    if (!best || score < best.score) best = { X, diff, score };
  }
  if (!best) throw new Error(`裁切后素材过短（${(N / SR).toFixed(1)}s），无法交叠`);
  return best.X;
}

/** 直接在源 PCM 的 [from,to) 帧上求 RMS 功率（带 start 偏移）。 */
let _srcPcm = null;
let _srcBase = 0;
function rmsPowerRange(fromAbs, toAbs) {
  let sum = 0;
  let cnt = 0;
  for (let i = fromAbs; i < toAbs; i++) {
    const a = _srcPcm[i * CH];
    const b = _srcPcm[i * CH + 1];
    sum += a * a + b * b;
    cnt += 2;
  }
  return cnt ? sum / cnt : 0;
}

function makeLoop(sourceFile, meta) {
  const src = decodePcm(sourceFile);
  const bounds = trimBounds(src);
  const N = bounds.end - bounds.start;
  _srcPcm = src;
  _srcBase = bounds.start;
  const X = chooseCrossfade(bounds.start, N);
  if (X < SR * 0.5) throw new Error(`裁切后素材过短（${(N / SR).toFixed(1)}s），无法交叠`);
  // T[0..N-1] = src[start..end-1]
  // out = T[X .. N-X-1] + (T[N-X .. N-1] 与 T[0 .. X-1] 等功率交叠)
  const L = N - X;
  const out = new Float32Array(L * CH);
  const mid = N - 2 * X; // P 长度（帧）
  for (let i = 0; i < mid; i++) {
    const si = (bounds.start + X + i) * CH;
    const di = i * CH;
    out[di] = src[si];
    out[di + 1] = src[si + 1];
  }
  for (let i = 0; i < X; i++) {
    const theta = ((i + 0.5) / X) * (Math.PI / 2);
    const go = Math.cos(theta);
    const gi = Math.sin(theta);
    const q = (bounds.start + N - X + i) * CH;
    const r = (bounds.start + i) * CH;
    const di = (mid + i) * CH;
    out[di] = src[q] * go + src[r] * gi;
    out[di + 1] = src[q + 1] * go + src[r + 1] * gi;
  }
  let peak = peakLinear(out);
  let gain = 1;
  if (peak > PEAK_LIMIT) {
    gain = PEAK_LIMIT / peak;
    for (let i = 0; i < out.length; i++) out[i] *= gain;
    peak = PEAK_LIMIT;
  }
  // 抗编码器边缘毛刺：首尾各 4ms 升余弦微坡（循环点两端都落到 0，避免 MP3 帧边界振铃造成爆音）
  const edge = Math.floor(SR * EDGE_FADE_SEC);
  for (let i = 0; i < edge; i++) {
    const gs = Math.sin(((i + 0.5) / edge) * (Math.PI / 2));
    const ge = Math.sin(((edge - 1 - i + 0.5) / edge) * (Math.PI / 2));
    const h = (L - edge + i) * CH;
    const t = i * CH;
    out[t] *= gs;
    out[t + 1] *= gs;
    out[h] *= ge;
    out[h + 1] *= ge;
  }
  const input = Buffer.from(out.buffer, out.byteOffset, out.byteLength);
  const args = [
    '-y', '-v', 'error', '-f', 'f32le', '-ar', String(SR), '-ac', String(CH), '-i', 'pipe:0',
    '-c:a', 'libmp3lame', '-b:a', '160k', '-ar', String(SR), '-ac', String(CH),
    '-map_metadata', '-1', '-id3v2_version', '3',
    '-metadata', `title=${meta.title}（2D 无缝循环母带）`,
    '-metadata', 'artist=SpecForge Contributors',
    '-metadata', `comment=CC BY 4.0 · 衍生自 ${meta.bgmId}（${meta.origin === 'ai' ? 'ACE-Step 1.5 XL Turbo, MIT' : '程序化原创 CC0'}）· 改动：裁去首尾淡入淡出 + ${CROSSFADE_SEC.toFixed(1)}s 等功率交叠循环母带 · ${meta.attribution}`,
    meta.outFile,
  ];
  const r = spawnSync('ffmpeg', args, { input, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`ffmpeg 编码失败 ${meta.sourceId}: ${r.stderr}`);
  return {
    trimStartSec: round(bounds.start / SR, 3),
    trimEndSec: round(bounds.end / SR, 3),
    trimmedDurationSec: round(N / SR, 3),
    crossfadeSec: round(X / SR, 3),
    loopDurationSec: round(L / SR, 3),
    gainDb: round(20 * Math.log10(gain), 2),
    envelope: { frameSec: FRAME_SEC, medianDb: bounds.medianDb, thresholdDb: bounds.thresholdDb },
  };
}

const assetById = new Map(AF.assets.map((a) => [a.id, a]));
const used = new Map();
for (const m of BGM_MAP.mappings) if (!used.has(m.bgmId)) used.set(m.bgmId, m);

if (checkMode) {
  const problems = [];
  if (!fs.existsSync(MANIFEST)) {
    console.error('✗ 缺少 library/2d/bgm-loop-manifest.json：先跑 npm run 2d-bgm-loops:build');
    process.exit(1);
  }
  const man = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const byId = new Map(man.entries.map((e) => [e.bgmId, e]));
  for (const [bgmId] of used) {
    const asset = assetById.get(bgmId);
    if (!asset) { problems.push(`${bgmId}: 素材库无此资产`); continue; }
    const entry = byId.get(bgmId);
    const reasons = man.untouched?.find((u) => u.bgmId === bgmId)?.reason;
    if (!entry) { if (!reasons) problems.push(`${bgmId}: 既无循环母带也不在 untouched 列表`); continue; }
    const abs = path.join(ROOT, entry.loopFile);
    if (!fs.existsSync(abs)) { problems.push(`${entry.loopFile}: 文件缺失`); continue; }
    const buf = fs.readFileSync(abs);
    if (buf.length !== entry.bytes) problems.push(`${entry.loopFile}: 字节数 ${buf.length} ≠ 清单 ${entry.bytes}`);
    if (sha256(buf) !== entry.sha256) problems.push(`${entry.loopFile}: sha256 与清单不符`);
    const srcAbs = path.join(ROOT, asset.file);
    if (fs.existsSync(srcAbs) && sha256(fs.readFileSync(srcAbs)) !== entry.sourceSha256) problems.push(`${bgmId}: 3D 源文件已变化，需重跑 2d-bgm-loops:build`);
    if (entry.metrics?.seamDiffDb != null && entry.metrics.seamDiffDb > SOURCE_SEAM_WARN_DB) problems.push(`${entry.loopFile}: 派生后循环首尾 RMS 差 ${entry.metrics.seamDiffDb} dB 仍 > ${SOURCE_SEAM_WARN_DB}`);
    if (entry.metrics?.boundaryJumpRatio != null && entry.metrics.boundaryJumpRatio > 6) problems.push(`${entry.loopFile}: 循环点跳变比 ${entry.metrics.boundaryJumpRatio} > 6`);
    if (entry.bitRate < SOURCE_BITRATE_MIN) problems.push(`${entry.loopFile}: 派生码率 ${entry.bitRate} 低于 128k`);
  }
  for (const e of man.entries) if (!used.has(e.bgmId)) problems.push(`${e.bgmId}: 已不在 2D BGM 复用映射中`);
  if (problems.length) {
    console.error('✗ 2D BGM 循环母带校验失败：');
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(`✓ 2D 无缝循环母带校验通过：${man.entries.length} 首母带 + ${man.untouched.length} 首沿用源文件（覆盖 ${used.size} 首唯一 BGM），哈希 / 字节 / 源一致性 / 循环指标全部通过`);
  process.exit(0);
}

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });
const entries = [];
const untouched = [];
for (const [bgmId, m] of used) {
  const asset = assetById.get(bgmId);
  if (!asset) throw new Error(`素材库无 BGM 资产：${bgmId}`);
  const sourceFile = path.join(ROOT, asset.file);
  if (!fs.existsSync(sourceFile)) throw new Error(`源文件缺失：${asset.file}`);
  const sourceBytes = fs.statSync(sourceFile).size;
  const sourceSha = sha256(fs.readFileSync(sourceFile));
  const srcPcm = decodePcm(sourceFile);
  const srcMetrics = measure(srcPcm);
  const srcBitRate = ffprobeBitRate(sourceFile);
  const trigger = [];
  if (srcMetrics.seamDiffDb != null && srcMetrics.seamDiffDb > SOURCE_SEAM_WARN_DB) trigger.push(`seamDiffDb=${srcMetrics.seamDiffDb}>${SOURCE_SEAM_WARN_DB}`);
  if (srcMetrics.tailRmsDb == null) trigger.push('tailSilent');
  if (srcBitRate < SOURCE_BITRATE_MIN) trigger.push(`bitRate=${srcBitRate}<${SOURCE_BITRATE_MIN}`);
  if (srcMetrics.boundaryJumpRatio != null && srcMetrics.boundaryJumpRatio > 6) trigger.push(`boundaryJumpRatio=${srcMetrics.boundaryJumpRatio}>6`);
  if (trigger.length === 0) {
    untouched.push({ bgmId, sourceId: asset.sourceId, origin: asset.origin, sourceSeamDiffDb: srcMetrics.seamDiffDb, sourceBitRate: srcBitRate, reason: '源曲首尾能量差 ≤6 dB 且码率 ≥128k，直接沿用源文件' });
    continue;
  }
  // sourceId 在不同 3D app 间可能重名（如 rhythm3d / kart-lap 都有 bgm-neon-pulse），文件名带 app 前缀
  const loopName = `${asset.app}__${asset.sourceId}.mp3`;
  const outFile = path.join(OUT_DIR, loopName);
  const loop = makeLoop(sourceFile, { title: asset.title, bgmId, origin: asset.origin, attribution: asset.attribution, sourceId: asset.sourceId, outFile });
  const loopBuf = fs.readFileSync(outFile);
  const loopPcm = decodePcm(outFile);
  const loopMetrics = measure(loopPcm);
  const bitRate = ffprobeBitRate(outFile);
  if (loopMetrics.seamDiffDb == null || loopMetrics.seamDiffDb > SOURCE_SEAM_WARN_DB) throw new Error(`${asset.sourceId}: 派生后 seamDiffDb=${loopMetrics.seamDiffDb} 仍超阈值`);
  if (loopMetrics.boundaryJumpRatio == null || loopMetrics.boundaryJumpRatio > 6) throw new Error(`${asset.sourceId}: 派生后 boundaryJumpRatio=${loopMetrics.boundaryJumpRatio} 超阈值`);
  const entry = {
    bgmId,
    sourceId: asset.sourceId,
    sourceFile: asset.file,
    sourceBytes,
    sourceSha256: sourceSha,
    sourceBitRate: srcBitRate,
    sourceMetrics: srcMetrics,
    trigger,
    loopFile: path.relative(ROOT, outFile).replaceAll('\\', '/'),
    url: `/forge-assets/assetforge/file/2d/bgm-loops/${loopName}`,
    bytes: loopBuf.length,
    sha256: sha256(loopBuf),
    bitRate,
    sampleRate: SR,
    channels: CH,
    ...loop,
    metrics: loopMetrics,
    usedBy2d: BGM_MAP.mappings.filter((x) => x.bgmId === bgmId).map((x) => x.slug),
  };
  entries.push(entry);
  console.log(`  ${asset.sourceId.padEnd(28)} seam ${String(srcMetrics.seamDiffDb).padStart(5)}→${String(loopMetrics.seamDiffDb).padStart(4)} dB  jump ${String(srcMetrics.boundaryJumpRatio).padStart(5)}→${String(loopMetrics.boundaryJumpRatio).padStart(4)}  trim ${entry.trimStartSec}..${entry.trimEndSec}s→${entry.loopDurationSec}s  ${(entry.bytes / 1024).toFixed(0)}KB`);
}
entries.sort((a, b) => a.bgmId.localeCompare(b.bgmId));
untouched.sort((a, b) => a.bgmId.localeCompare(b.bgmId));
const manifest = {
  schemaVersion: '1.0',
  name: 'SpecForge 2D 无缝循环 BGM 母带 manifest',
  generatedBy: 'scripts/build-2d-bgm-loops.mjs',
  policy: {
    scope: '仅对 2D 复用 BGM 中客观 QC 不达标的曲目派生；3D 源文件保持原样、只读不改',
    trigger: `源曲首尾 0.5s RMS 差 > ${SOURCE_SEAM_WARN_DB} dB，或尾段静音，或码率 < 128 kbps，或循环点 PCM 跳变比 > 6`,
    derived: `裁去首尾淡入/淡出（阈值 = 中位帧能量 − ${TRIM_BELOW_MEDIAN_DB} dB，留 50ms 余量）+ ${CROSSFADE_SEC.toFixed(1)}s 等功率交叠循环 + 48 kHz 立体声 MP3 160 kbps；峰值上限 ${PEAK_LIMIT}（${round(20 * Math.log10(PEAK_LIMIT), 2)} dBFS）`,
    license: 'CC BY 4.0（衍生自 SpecForge 素材库 CC BY 4.0 BGM，署名 SpecForge Contributors；已在导出署名中标注改动）',
    runtime: '2D standard / rich 档与 PWA 外置 assets/bgm.mp3 使用本循环母带；Asset Forge 目录中母带挂在源 BGM 的 loop2d 字段，原文件保持不变',
  },
  counts: {
    uniqueSources: used.size,
    loopMasters: entries.length,
    untouched: untouched.length,
    loopBytes: entries.reduce((s, e) => s + e.bytes, 0),
  },
  entries,
  untouched,
};
fs.writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log(`✓ 已写 ${path.relative(ROOT, MANIFEST)}：${entries.length} 首循环母带（${(manifest.counts.loopBytes / 1024 / 1024).toFixed(2)} MB）+ ${untouched.length} 首沿用源文件`);
