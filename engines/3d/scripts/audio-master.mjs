#!/usr/bin/env node
// 3D 游戏生成器 · AI BGM 母带后处理（无缝循环 + EBU R128 响度 + 160 kbps MP3 交付）
//
// 用法：
//   node scripts/audio-master.mjs                  # 处理 bgm-runs.json 中全部成功曲目
//   node scripts/audio-master.mjs --app=golf3d --id=bgm-garden --force
//   node scripts/audio-master.mjs --dry
//
// 流程：原始 FLAC（48 kHz 立体声）→ 等比功率交叉淡化 2.0s 成无缝循环 → 两遍 loudnorm（-16 LUFS / -1.5 dBTP）
//      → libmp3lame 160 kbps CBR 48 kHz → 覆盖 apps/<slug>/<manifest BGM file> → 写入 assets-src/audio/bgm-master.json。
// 诚实边界：仅做客观声学 QC（时长/响度/真峰值/削波/循环接缝），不等同于人工听审；主观听感需用户或后续盲测确认。

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BRIEFS_PATH = join(root, 'assets-src', 'audio', 'bgm-briefs.json');
const RUNS_PATH = join(root, 'assets-src', 'audio', 'bgm-runs.json');
const MASTER_PATH = join(root, 'assets-src', 'audio', 'bgm-master.json');

const argv = process.argv.slice(2);
const arg = (name, dflt = '') => {
  const eq = argv.find((a) => a.startsWith(`${name}=`));
  if (eq) return eq.slice(name.length + 1);
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] ?? dflt : dflt;
};
const FLAG = (name) => argv.includes(name);
const APPS = arg('--app').split(',').filter(Boolean);
const IDS = arg('--id').split(',').filter(Boolean);
const FORCE = FLAG('--force');
const DRY = FLAG('--dry');

const briefsDoc = JSON.parse(readFileSync(BRIEFS_PATH, 'utf8'));
const runsDoc = JSON.parse(readFileSync(RUNS_PATH, 'utf8'));
const master = existsSync(MASTER_PATH)
  ? JSON.parse(readFileSync(MASTER_PATH, 'utf8'))
  : { schemaVersion: '1.0', spec: {}, tasks: {} };
master.tasks = master.tasks || {};
master.spec = {
  targetLufs: briefsDoc.policy.targetLufs,
  targetTruePeakDbtp: briefsDoc.policy.targetTruePeakDbtp,
  loopCrossfadeSec: briefsDoc.policy.loopCrossfadeSec,
  encode: briefsDoc.policy.encode,
  sampleRate: 48000,
  channels: 2,
  loudnormLra: 11,
  linearLoudnorm: true,
};
const saveMaster = () => {
  master.updatedAt = new Date().toISOString();
  writeFileSync(MASTER_PATH, JSON.stringify(master, null, 2) + '\n', 'utf8');
};

const SR = 48000;
const CH = 2;
const XF = Math.round((Number(briefsDoc.policy.loopCrossfadeSec) || 2.0) * SR);
const TARGET_I = Number(briefsDoc.policy.targetLufs) || -16;
const TARGET_TP = Number(briefsDoc.policy.targetTruePeakDbtp) || -1.5;

function run(cmd, args, opts = {}) {
  const p = spawnSync(cmd, args, { encoding: opts.binary ? undefined : 'utf8', maxBuffer: opts.maxBuffer || 512 * 1024 * 1024 });
  if (p.error) throw new Error(`${cmd} spawn failed: ${p.error.message}`);
  return p;
}

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function parseLoudnorm(stderr) {
  const i = stderr.lastIndexOf('{');
  const j = stderr.lastIndexOf('}');
  if (i < 0 || j <= i) throw new Error(`loudnorm JSON not found: ${stderr.slice(-300)}`);
  return JSON.parse(stderr.slice(i, j + 1));
}

function probe(file) {
  const p = run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size,bit_rate', '-show_entries', 'stream=codec_name,sample_rate,channels', '-of', 'json', file]);
  if (p.status !== 0) throw new Error(`ffprobe failed: ${p.stderr}`);
  const j = JSON.parse(p.stdout);
  return { duration: Number(j.format.duration), size: Number(j.format.size), bitrate: Number(j.format.bit_rate || 0), ...(j.streams?.[0] || {}) };
}

function measure(file, inputArgs = []) {
  const p = run('ffmpeg', ['-hide_banner', '-nostats', ...inputArgs, '-i', file, '-af', `loudnorm=I=${TARGET_I}:TP=${TARGET_TP}:LRA=11:print_format=json`, '-f', 'null', '-']);
  if (p.status !== 0) throw new Error(`loudnorm failed: ${p.stderr.slice(-400)}`);
  return parseLoudnorm(p.stderr);
}

function decodeF32(file, extraArgs = []) {
  const p = run('ffmpeg', ['-v', 'error', ...extraArgs, '-i', file, '-map', '0:a:0', '-f', 'f32le', '-ar', String(SR), '-ac', String(CH), '-'], { binary: true, maxBuffer: 600 * 1024 * 1024 });
  if (p.status !== 0) throw new Error(`decode failed: ${String(p.stderr).slice(-400)}`);
  const b = p.stdout;
  const out = new Float32Array(Math.floor(b.length / 4));
  for (let i = 0; i < out.length; i += 1) out[i] = b.readFloatLE(i * 4);
  return out;
}

function peakStats(samples) {
  let peak = 0;
  let clipped = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
    if (a >= 0.9999) clipped += 1;
  }
  return { peakDbfs: Number((20 * Math.log10(Math.max(peak, 1e-9))).toFixed(2)), clippedSamples: clipped };
}

function masterOne(key, runRec) {
  const rawPath = runRec.rawPath;
  if (!rawPath || !existsSync(rawPath)) throw new Error(`raw missing: ${rawPath}`);
  const outAbs = resolve(root, 'apps', runRec.app, 'public', runRec.file);
  if (!existsSync(dirname(outAbs))) throw new Error(`output dir missing: ${dirname(outAbs)}`);
  const rawStat = probe(rawPath);
  if (rawStat.duration < 20) throw new Error(`raw too short: ${rawStat.duration}s`);

  // 1) 解码 48k 立体声 f32 → 等比功率交叉淡化生成无缝循环（输出尾端接回开头连续）
  const raw = decodeF32(rawPath);
  const frames = Math.floor(raw.length / CH);
  if (frames <= XF * 3) throw new Error(`raw frames too few: ${frames}`);
  const outFrames = frames - XF;
  const loop = new Float32Array(outFrames * CH);
  for (let t = 0; t < outFrames; t += 1) {
    const L = raw[t * CH];
    const R = raw[t * CH + 1];
    loop[t * CH] = L;
    loop[t * CH + 1] = R;
  }
  for (let t = 0; t < XF; t += 1) {
    const theta = (t / XF) * (Math.PI / 2);
    const fin = Math.sin(theta);
    const fout = Math.cos(theta);
    const headL = raw[t * CH];
    const headR = raw[t * CH + 1];
    const tailIdx = (outFrames + t) * CH;
    const tailL = raw[tailIdx];
    const tailR = raw[tailIdx + 1];
    loop[t * CH] = headL * fin + tailL * fout;
    loop[t * CH + 1] = headR * fin + tailR * fout;
  }

  const tempDir = join(tmpdir(), 'g3d-audio-master');
  mkdirSync(tempDir, { recursive: true });
  const safeKey = key.replace(/[^a-z0-9-]+/gi, '_');
  const loopPcm = join(tempDir, `${safeKey}.loop.f32`);
  const outTmp = join(tempDir, `${safeKey}.mp3`);
  const loopBuf = Buffer.allocUnsafe(loop.length * 4);
  for (let i = 0; i < loop.length; i += 1) loopBuf.writeFloatLE(loop[i], i * 4);
  writeFileSync(loopPcm, loopBuf);

  // 2) 两遍 loudnorm（linear=true：全程恒定增益，不破坏循环动态）
  const m1 = measure(loopPcm, ['-f', 'f32le', '-ar', String(SR), '-ac', String(CH)]);
  const af = `loudnorm=I=${TARGET_I}:TP=${TARGET_TP}:LRA=11:measured_I=${m1.input_i}:measured_LRA=${m1.input_lra}:measured_TP=${m1.input_tp}:measured_thresh=${m1.input_thresh}:offset=${m1.target_offset}:linear=true:print_format=json`;
  let qc = null;
  let qcErrors = [];
  for (let pass = 0; pass < 2; pass += 1) {
    const afUse = pass === 0 ? af : 'acompressor=threshold=-18dB:ratio=2:attack=10:release=150,loudnorm=I=-16:TP=-2.0:LRA=11';
    const enc = run('ffmpeg', [
      '-y', '-v', 'error', '-f', 'f32le', '-ar', String(SR), '-ac', String(CH), '-i', loopPcm,
      '-af', afUse,
      '-c:a', 'libmp3lame', '-b:a', '160k', '-ar', String(SR), '-ac', '2',
      '-id3v2_version', '3',
      '-metadata', `title=${runRec.id}`,
      '-metadata', `album=${runRec.app} · 3D Game Generator`,
      '-metadata', 'artist=ACE-Step 1.5 XL Turbo (MIT)',
      '-metadata', 'comment=AI-generated instrumental BGM; model ACE-Step 1.5 XL Turbo (MIT, Copyright (c) 2026 ACEStep)',
      outTmp,
    ]);
    if (enc.status !== 0) throw new Error(`mp3 encode failed: ${enc.stderr.slice(-500)}`);

    // 3) 客观 QC（编码后实测）
    const mp3Stat = probe(outTmp);
    const m2 = measure(outTmp);
    const decoded = decodeF32(outTmp);
    const ps = peakStats(decoded);
    const seam = Math.abs(decoded[0] - decoded[decoded.length - CH]) + Math.abs(decoded[1] - decoded[decoded.length - CH + 1]);
    qc = {
      integratedLufs: Number(Number(m2.input_i).toFixed(2)),
      truePeakDbtp: Number(Number(m2.input_tp).toFixed(2)),
      lra: Number(Number(m2.input_lra).toFixed(2)),
      peakDbfs: ps.peakDbfs,
      clippedSamples: ps.clippedSamples,
      loopSeamDelta: Number(seam.toFixed(5)),
      durationSec: Number(mp3Stat.duration.toFixed(3)),
      sampleRate: Number(mp3Stat.sample_rate),
      channels: Number(mp3Stat.channels),
      bitrateKbps: Math.round((mp3Stat.bitrate || 0) / 1000),
      codec: mp3Stat.codec_name,
      fallbackDynamicsApplied: pass === 1,
    };
    qcErrors = [];
    if (Math.abs(qc.integratedLufs - TARGET_I) > 1.2) qcErrors.push(`LUFS ${qc.integratedLufs} vs ${TARGET_I}`);
    if (qc.truePeakDbtp > -0.8) qcErrors.push(`true peak ${qc.truePeakDbtp} dBTP too hot`);
    if (qc.clippedSamples > 0) qcErrors.push(`clipped samples ${qc.clippedSamples}`);
    if (qc.durationSec < 20) qcErrors.push(`duration ${qc.durationSec}s too short`);
    if (qc.sampleRate !== 48000 || qc.channels !== 2) qcErrors.push(`format ${qc.sampleRate}/${qc.channels}`);
    const onlyTruePeak = qcErrors.length === 1 && qcErrors[0].startsWith('true peak');
    if (qcErrors.length === 0 || pass === 1 || !onlyTruePeak) break;
    // 真峰值超限时下一轮改用 2:1 轻压缩（-18dB 阈值）+ 动态 loudnorm（TP -2.0）后复测
  }

  const rec = {
    app: runRec.app,
    id: runRec.id,
    file: runRec.file,
    seed: runRec.seed,
    model: runRec.model,
    checkpoint: runRec.checkpoint,
    license: runRec.license,
    rawPath,
    rawDurationSec: rawStat.duration,
    loopCrossfadeSec: XF / SR,
    qc,
    qcOk: qcErrors.length === 0,
    qcErrors,
    bytes: statSync(outTmp).size,
    sha256: sha256(readFileSync(outTmp)),
    masteredAt: new Date().toISOString(),
    subjectiveReview: '未做人工听审（AI 客观声学 QC 通过；主观听感待用户试听确认）',
  };

  // 4) QC 未通过也保留交付文件供人工判断？不：写入 master 记录错误，但不覆盖现有正式音频，避免坏音频进包
  if (qcErrors.length === 0) {
    // 原子替换：先复制到目标同目录临时文件，再 rename 覆盖（Windows 下同盘 rename 原子）
    const staged = `${outAbs}.g3d-audio-tmp`;
    copyFileSync(outTmp, staged);
    renameSync(staged, outAbs);
    rec.bytes = statSync(outAbs).size;
    rec.sha256 = sha256(readFileSync(outAbs));
  } else {
    rec.reason = 'QC_FAILED_NOT_DELIVERED';
  }
  try { rmSync(loopPcm, { force: true }); rmSync(outTmp, { force: true }); } catch { /* ignore */ }
  return rec;
}

const keys = Object.keys(runsDoc.runs || {}).filter((key) => {
  const r = runsDoc.runs[key];
  if (r.status !== 'success') return false;
  if (APPS.length && !APPS.includes(r.app)) return false;
  if (IDS.length && !IDS.includes(r.id)) return false;
  return true;
});
if (!keys.length) throw new Error('no successful runs matched');

if (DRY) {
  for (const key of keys) {
    const r = runsDoc.runs[key];
    const prev = master.tasks[key];
    console.log(`${key} raw=${r.rawPath} delivered=${prev?.qcOk ? 'yes' : 'no'} -> apps/${r.app}/${r.file}`);
  }
  process.exit(0);
}

let mastered = 0;
let failed = 0;
for (const key of keys) {
  const r = runsDoc.runs[key];
  const prev = master.tasks[key];
  const outAbs = resolve(root, 'apps', r.app, 'public', r.file);
  if (!FORCE && prev?.qcOk && existsSync(outAbs) && prev.sha256 === sha256(readFileSync(outAbs))) {
    console.log(`skip mastered ${key}`);
    continue;
  }
  try {
    const rec = masterOne(key, r);
    master.tasks[key] = rec;
    saveMaster();
    if (rec.qcOk) {
      mastered += 1;
      console.log(`[master] OK ${key} ${rec.qc.durationSec}s ${rec.qc.integratedLufs} LUFS TP=${rec.qc.truePeakDbtp} ${rec.qc.bitrateKbps}kbps ${(rec.bytes / 1024).toFixed(0)}KB -> ${rec.file}`);
    } else {
      failed += 1;
      console.error(`[master] QC FAIL ${key}: ${rec.qcErrors.join('; ')}`);
    }
  } catch (e) {
    failed += 1;
    master.tasks[key] = { ...(prev || {}), app: r.app, id: r.id, file: r.file, qcOk: false, error: String(e.message || e).slice(0, 600), masteredAt: new Date().toISOString() };
    saveMaster();
    console.error(`[master] FAIL ${key}: ${String(e.message || e).slice(0, 300)}`);
  }
}
console.log(`[master] DONE newOk=${mastered} totalOk=${Object.values(master.tasks).filter((t) => t.qcOk).length} failed=${failed}`);
if (failed > 0) process.exitCode = 2;
