#!/usr/bin/env node
// 3D 游戏生成器 · 旗舰 BGM 本地 ComfyUI（ACE-Step 1.5 XL Turbo）批量生成器
//
// 用法：
//   node scripts/audio-bgm.mjs                      # 生成所有尚未成功的曲目
//   node scripts/audio-bgm.mjs --app=lane-runner --id=bgm-neon-drive
//   node scripts/audio-bgm.mjs --force --app=golf3d # 强制重跑某款
//   node scripts/audio-bgm.mjs --dry                # 只打印将提交的简报
//
// 许可门禁：只允许 ACE-Step 1.5 XL Turbo（MIT，Copyright (c) 2026 ACEStep；输出无使用限制）。
// 生成账本：assets-src/audio/bgm-runs.json；原始无损 FLAC 留在 ComfyUI/output/g3d-bgm/raw/，不提交进仓库。
// 后处理：scripts/audio-master.mjs（响度归一 + 无缝循环交叉淡化 + 160 kbps MP3）。

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BRIEFS_PATH = join(root, 'assets-src', 'audio', 'bgm-briefs.json');
const RUNS_PATH = join(root, 'assets-src', 'audio', 'bgm-runs.json');
const HOST = process.env.COMFY_HOST || 'http://127.0.0.1:8188';
const COMFY_OUTPUT_DIR = process.env.COMFY_OUTPUT_DIR || 'D:/ComfyUI/output';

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
const LIMIT = Number(arg('--limit', '0')) || 0;
const FORCE = FLAG('--force');
const DRY = FLAG('--dry');

const briefsDoc = JSON.parse(readFileSync(BRIEFS_PATH, 'utf8'));
const M = briefsDoc.model;
const APPROVED_MODEL = 'acestep_v1.5_xl_turbo_bf16.safetensors';
if (M.checkpoint !== APPROVED_MODEL || M.license !== 'MIT') {
  throw new Error(`license gate: 只允许已核验 MIT 的 ACE-Step 1.5 XL Turbo（当前 ${M.checkpoint} / ${M.license}）`);
}

const SAFE_KEYS = ['C', 'C#', 'Db', 'D', 'D#', 'Eb', 'E', 'F', 'F#', 'Gb', 'G', 'G#', 'Ab', 'A', 'A#', 'Bb', 'B'];
function safeKeyscale(key) {
  const base = String(key || 'C major').split('/')[0].trim();
  const m = base.match(/^([A-G][#b]?)\s+(major|minor)$/i);
  if (m && SAFE_KEYS.includes(m[1])) return `${m[1]} ${m[2].toLowerCase()}`;
  return 'C major';
}

const runs = existsSync(RUNS_PATH)
  ? JSON.parse(readFileSync(RUNS_PATH, 'utf8'))
  : { schemaVersion: '1.0', model: M, updatedAt: '', runs: {} };
runs.runs = runs.runs || {};
runs.model = { name: M.name, checkpoint: M.checkpoint, license: M.license, officialUrl: M.officialUrl };
const saveRuns = () => {
  runs.updatedAt = new Date().toISOString();
  writeFileSync(RUNS_PATH, JSON.stringify(runs, null, 2) + '\n', 'utf8');
};

function manifestBgmPath(app, id) {
  const manifestPath = join(root, 'apps', app, 'assets.manifest.json');
  if (!existsSync(manifestPath)) throw new Error(`missing manifest: apps/${app}/assets.manifest.json`);
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const entry = (manifest.entries || []).find((e) => e.type === 'bgm' && e.id === id);
  if (!entry) throw new Error(`missing bgm entry: ${app}/${id}`);
  return entry.file.replace(/^public\//, '');
}

function buildWorkflow(brief, seed, prefix) {
  const D = Number(brief.seconds) || 60;
  const tags = `${brief.tags} BPM ${brief.bpm}. Key ${brief.key}. ${briefsDoc.policy.instrumentalSuffix}`;
  return {
    '104': { class_type: 'UNETLoader', inputs: { unet_name: M.checkpoint, weight_dtype: 'default' } },
    '106': { class_type: 'VAELoader', inputs: { vae_name: M.vae } },
    '98': { class_type: 'EmptyAceStep1.5LatentAudio', inputs: { seconds: D, batch_size: 1 } },
    '105': { class_type: 'DualCLIPLoader', inputs: { clip_name1: M.clip1, clip_name2: M.clip2, type: 'ace', device: 'default' } },
    '94': {
      class_type: 'TextEncodeAceStepAudio1.5',
      inputs: {
        tags,
        lyrics: '[instrumental]',
        seed,
        bpm: Number(brief.bpm),
        duration: D,
        timesignature: String(brief.timesignature || '4'),
        language: 'en',
        keyscale: safeKeyscale(brief.key),
        generate_audio_codes: true,
        cfg_scale: 2,
        temperature: 0.85,
        top_p: 0.9,
        top_k: 0,
        min_p: 0,
        clip: ['105', 0],
      },
    },
    '47': { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['94', 0] } },
    '78': { class_type: 'ModelSamplingAuraFlow', inputs: { shift: M.shift, sampling: 'flow', model: ['104', 0] } },
    '3': {
      class_type: 'KSampler',
      inputs: {
        seed,
        steps: M.steps,
        cfg: M.cfg,
        sampler_name: M.sampler,
        scheduler: M.scheduler,
        denoise: 1,
        model: ['78', 0],
        positive: ['94', 0],
        negative: ['47', 0],
        latent_image: ['98', 0],
      },
    },
    '18': { class_type: 'VAEDecodeAudio', inputs: { samples: ['3', 0], vae: ['106', 0] } },
    '111': { class_type: 'SaveAudioAdvanced', inputs: { filename_prefix: prefix, format: 'flac', audio: ['18', 0] } },
  };
}

async function api(path, data) {
  const res = await fetch(`${HOST}${path}`, data === undefined
    ? undefined
    : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
  const text = await res.text();
  if (!res.ok) throw new Error(`${path} HTTP ${res.status}: ${text.slice(0, 600)}`);
  return JSON.parse(text);
}

async function runOne(brief, attempt) {
  const key = `${brief.app}/${brief.id}`;
  const seed = brief.seed + attempt * 1000;
  const prefix = `g3d-bgm/raw/${brief.app}/${brief.id}_s${seed}`;
  const workflow = buildWorkflow(brief, seed, prefix);
  const t0 = Date.now();
  const sub = await api('/prompt', { prompt: workflow, client_id: 'g3d-bgm-pipeline' });
  if (!sub.prompt_id) throw new Error(`no prompt_id: ${JSON.stringify(sub).slice(0, 400)}`);
  const promptId = sub.prompt_id;
  let hist = null;
  for (;;) {
    await new Promise((r) => setTimeout(r, 3000));
    const j = await api(`/history/${promptId}`);
    if (j[promptId]) { hist = j[promptId]; break; }
    if (Date.now() - t0 > 20 * 60 * 1000) throw new Error('timeout after 20 min');
  }
  const elapsedSec = Number(((Date.now() - t0) / 1000).toFixed(1));
  const ok = hist.status?.status_str === 'success';
  const out = Object.values(hist.outputs || {}).flatMap((o) => o.audio || [])[0] || null;
  const rawPath = out ? join(COMFY_OUTPUT_DIR, out.subfolder || '', out.filename).replace(/\\/g, '/') : '';
  const rec = {
    app: brief.app,
    id: brief.id,
    file: manifestBgmPath(brief.app, brief.id),
    key,
    seed,
    attempt,
    bpm: brief.bpm,
    keyScale: brief.key,
    timesignature: String(brief.timesignature || '4'),
    secondsRequested: brief.seconds,
    tags: brief.tags,
    prompt: `${brief.tags} BPM ${brief.bpm}. Key ${brief.key}. ${briefsDoc.policy.instrumentalSuffix}`,
    model: M.name,
    checkpoint: M.checkpoint,
    license: M.license,
    promptId,
    elapsedSec,
    status: ok ? 'success' : 'failed',
    comfyFile: out?.filename || '',
    comfySubfolder: out?.subfolder || '',
    rawPath: ok ? rawPath : '',
    error: ok ? '' : JSON.stringify(hist.status || {}).slice(0, 900),
    generatedAt: new Date().toISOString(),
  };
  if (ok && (!rec.rawPath || !existsSync(rawPath))) throw new Error(`output missing: ${rawPath}`);
  runs.runs[key] = rec;
  saveRuns();
  console.log(`[${new Date().toISOString().slice(11, 19)}] ${rec.status} ${key} seed=${seed} ${elapsedSec}s -> ${rec.rawPath || rec.error.slice(0, 120)}`);
  if (!ok) throw new Error(rec.error || 'generation failed');
  return rec;
}

const selected = briefsDoc.briefs.filter((b) => {
  if (APPS.length && !APPS.includes(b.app)) return false;
  if (IDS.length && !IDS.includes(b.id)) return false;
  return true;
});
if (!selected.length) throw new Error('no briefs matched');

if (DRY) {
  for (const b of selected) console.log(`${b.app}/${b.id} bpm=${b.bpm} key=${b.key} ts=${b.timesignature} seed=${b.seed} -> apps/${b.app}/${manifestBgmPath(b.app, b.id)}`);
  process.exit(0);
}

try {
  const stats = await api('/system_stats');
  console.log(`[audio-bgm] ComfyUI ${stats.system?.comfyui_version || '?'} online @ ${HOST}; model=${M.name} (${M.license}); briefs=${selected.length}`);
} catch (e) {
  console.error(`[audio-bgm] ComfyUI 不可达 ${HOST}: ${e.message}`);
  process.exit(1);
}

let done = 0;
for (const brief of selected) {
  const key = `${brief.app}/${brief.id}`;
  const prev = runs.runs[key];
  if (!FORCE && prev?.status === 'success' && prev.rawPath && existsSync(prev.rawPath)) {
    console.log(`skip existing ${key}`);
    continue;
  }
  if (LIMIT && done >= LIMIT) break;
  let ok = false;
  for (let attempt = 0; attempt < 3 && !ok; attempt += 1) {
    try {
      await runOne(brief, attempt);
      ok = true;
    } catch (e) {
      console.error(`[audio-bgm] FAIL ${key} attempt=${attempt + 1}: ${String(e.message || e).slice(0, 300)}`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  if (ok) done += 1;
}
const okCount = Object.values(runs.runs).filter((r) => r.status === 'success').length;
console.log(`[audio-bgm] DONE generated=${done} totalSuccess=${okCount}/${briefsDoc.briefs.length}`);
if (okCount < briefsDoc.briefs.length) process.exitCode = 2;
