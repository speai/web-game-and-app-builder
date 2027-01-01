#!/usr/bin/env node
// 3D 游戏生成器 · AI BGM 交付登记器
//
// 功能：
//   1. 将 assets-src/audio/bgm-master.json 中 QC 通过的 AI BGM 回写各 apps/<slug>/assets.manifest.json（bytes/sourceTool/model/workflow/prompt/seed/license/note）。
//   2. 同步 docs/assets-ledger.csv 对应 BGM 行（14 列固定表头，字段内半角逗号替换为全角，避免破坏逐行 split(',') 门禁）。
//   3. 在 docs/data/model-licenses.csv 登记 ACE-Step 1.5 主检查点、VAE 与 Qwen3 文本编码器（MIT / Apache-2.0，均为 zero-condition）。
//   4. --check 模式只校验登记是否与音频产物/master 账本一致，不写文件（可用于门禁）。
//
// 用法：
//   node scripts/audio-apply.mjs
//   node scripts/audio-apply.mjs --check
//
// 注意：任何单款游戏重跑 scripts/<slug>-manifest.mjs 后，需再次执行本脚本恢复 AI BGM 元数据。

import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BRIEFS_PATH = join(root, 'assets-src', 'audio', 'bgm-briefs.json');
const RUNS_PATH = join(root, 'assets-src', 'audio', 'bgm-runs.json');
const MASTER_PATH = join(root, 'assets-src', 'audio', 'bgm-master.json');
const LEDGER_PATH = join(root, 'docs', 'assets-ledger.csv');
const MODELS_PATH = join(root, 'docs', 'data', 'model-licenses.csv');
const HEADER = 'app,id,type,file,bytes,sourceTool,toolVersion,model,workflow,prompt,seed,license,createdAt,note';
const CHECK = process.argv.includes('--check');

const briefsDoc = JSON.parse(readFileSync(BRIEFS_PATH, 'utf8'));
const runsDoc = JSON.parse(readFileSync(RUNS_PATH, 'utf8'));
const masterDoc = JSON.parse(readFileSync(MASTER_PATH, 'utf8'));

const MODEL_FILES = 'acestep_v1.5_xl_turbo_bf16.safetensors + ace_1.5_vae.safetensors + qwen_0.6b_ace15.safetensors + qwen_4b_ace15.safetensors';
const WORKFLOW = 'scripts/audio-bgm.mjs + scripts/audio-master.mjs + assets-src/audio/bgm-briefs.json';
const TOOL_VERSION = 'ComfyUI 0.50.0 + ACE-Step 1.5 XL Turbo';
const LICENSE_NOTE = 'Blender 模型为本项目原创（CC0-1.0）；ComfyUI 出图全部由 docs/data/model-licenses.csv 中 approved 模型生成（Apache-2.0 等，输出无使用限制）；BGM 由 ACE-Step 1.5 XL Turbo（MIT，Copyright (c) 2026 ACEStep）本地生成，输出无使用限制；SFX 与 rhythm3d 谱面绑定曲目为原创程序化合成（CC0-1.0）。';

const clean = (v) => String(v ?? '').replace(/,/g, '，').replace(/\r?\n/g, ' ').trim();

function bgmNote(brief, run, m) {
  const q = m.qc;
  return [
    `ACE-Step 1.5 XL Turbo 本地 ComfyUI 生成纯器乐 BGM（${brief.bpm} BPM · ${brief.key} · ${brief.timesignature}/4）`,
    `${q.durationSec}s 无缝循环（${m.loopCrossfadeSec}s 等比功率交叉淡化）`,
    `${q.integratedLufs} LUFS / TP ${q.truePeakDbtp} dBTP / ${q.bitrateKbps} kbps ${q.sampleRate} Hz`,
    `seed=${run.seed}`,
    'MIT（Copyright (c) 2026 ACEStep）AI 客观 QC 通过（未人工听审）',
    'src=assets-src/audio/bgm-briefs.json',
  ].join('；');
}

function manifestEntry(brief, run, m, bytes) {
  return {
    id: brief.id,
    type: 'bgm',
    file: run.file.startsWith('public/') ? run.file : `public/${run.file}`,
    bytes,
    sourceTool: 'comfyui',
    toolVersion: TOOL_VERSION,
    model: MODEL_FILES,
    workflow: WORKFLOW,
    prompt: run.prompt,
    seed: String(run.seed),
    license: 'MIT',
    createdAt: '2026-12-31',
    note: bgmNote(brief, run, m),
  };
}

const modelRows = [
  ['acestep_v1.5_xl_turbo_bf16.safetensors', 'diffusion', 'ACE-Step 1.5 XL Turbo', 'MIT', 'allowed', 'no-restrictions', 'https://github.com/ace-step/ACE-Step-1.5 ; https://huggingface.co/ACE-Step/acestep-v15-xl-turbo', '2026-12-31', 'approved', 'Official ACE-Step-1.5 repo LICENSE is MIT (Copyright (c) 2026 ACEStep) and generated music may be used commercially without restriction'],
  ['ace_1.5_vae.safetensors', 'vae', 'ACE-Step 1.5 Oobleck VAE', 'MIT', 'allowed', 'no-restrictions', 'https://github.com/ace-step/ACE-Step-1.5', '2026-12-31', 'approved', 'Bundled VAE of ACE-Step 1.5 released under MIT by ACEStep'],
  ['qwen_0.6b_ace15.safetensors', 'text_encoder', 'Qwen3-Embedding-0.6B (ACE-Step 1.5 text encoder)', 'Apache-2.0', 'allowed', 'no-restrictions', 'https://huggingface.co/Qwen/Qwen3-Embedding-0.6B ; https://github.com/ace-step/ACE-Step-1.5', '2026-12-31', 'approved', 'Official ACE-Step 1.5 text encoder based on Apache-2.0 Qwen3-Embedding-0.6B'],
  ['qwen_4b_ace15.safetensors', 'text_encoder', 'Qwen3-4B (ACE-Step 1.5 XL text encoder)', 'Apache-2.0', 'allowed', 'no-restrictions', 'https://huggingface.co/Qwen/Qwen3-4B ; https://github.com/ace-step/ACE-Step-1.5', '2026-12-31', 'approved', 'Official ACE-Step 1.5 XL text encoder based on Apache-2.0 Qwen3-4B'],
];

const errors = [];
const ready = [];
for (const brief of briefsDoc.briefs) {
  const key = `${brief.app}/${brief.id}`;
  const run = runsDoc.runs?.[key];
  const m = masterDoc.tasks?.[key];
  if (!run || run.status !== 'success') { errors.push(`${key}: missing successful generation run`); continue; }
  if (!m || !m.qcOk) { errors.push(`${key}: missing/QC-failed master record`); continue; }
  const relFile = run.file.startsWith('public/') ? run.file : `public/${run.file}`;
  const abs = resolve(root, 'apps', brief.app, relFile);
  if (!existsSync(abs)) { errors.push(`${key}: delivered file missing: apps/${brief.app}/${relFile}`); continue; }
  ready.push({ brief, run, m, abs, key });
}

if (CHECK) {
  const ledgerRows = readFileSync(LEDGER_PATH, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).slice(1).filter((l) => l.trim()).map((l) => l.split(','));
  const ledgerMap = new Map(ledgerRows.map((cols) => [`${cols[0]}|${cols[1]}|${cols[2]}`, cols]));
  for (const { brief, run, m, abs, key } of ready) {
    const manifest = JSON.parse(readFileSync(join(root, 'apps', brief.app, 'assets.manifest.json'), 'utf8'));
    const entry = manifest.entries.find((e) => e.type === 'bgm' && e.id === brief.id);
    if (!entry) { errors.push(`${key}: manifest entry missing`); continue; }
    if (entry.sourceTool !== 'comfyui' || entry.license !== 'MIT' || entry.seed !== String(run.seed)) errors.push(`${key}: manifest metadata not applied`);
    if (entry.bytes !== statSync(abs).size) errors.push(`${key}: manifest bytes ${entry.bytes} != ${statSync(abs).size}`);
    const cols = ledgerMap.get(`${brief.app}|${brief.id}|bgm`);
    if (!cols) errors.push(`${key}: ledger row missing`);
    else if (Number(cols[4]) !== statSync(abs).size || cols[5] !== 'comfyui' || cols[11] !== 'MIT') errors.push(`${key}: ledger row out of sync`);
  }
  if (errors.length) {
    console.error(`[audio-apply] CHECK FAIL (${errors.length}):\n` + errors.slice(0, 20).join('\n'));
    process.exit(1);
  }
  console.log(`[audio-apply] CHECK OK: ${ready.length} AI BGM entries consistent (manifest + ledger + bytes + master QC)`);
  process.exit(0);
}

// ---- 1) 逐 app 更新 assets.manifest.json ----
const byApp = new Map();
for (const item of ready) {
  if (!byApp.has(item.brief.app)) byApp.set(item.brief.app, []);
  byApp.get(item.brief.app).push(item);
}
let touchedEntries = 0;
for (const [app, items] of byApp) {
  const manifestPath = join(root, 'apps', app, 'assets.manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  manifest.licenseNote = LICENSE_NOTE;
  for (const { brief, run, m, abs } of items) {
    const idx = manifest.entries.findIndex((e) => e.type === 'bgm' && e.id === brief.id);
    if (idx < 0) throw new Error(`manifest bgm entry missing: ${app}/${brief.id}`);
    manifest.entries[idx] = manifestEntry(brief, run, m, statSync(abs).size);
    touchedEntries += 1;
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

// ---- 2) 同步 docs/assets-ledger.csv ----
const ledgerRaw = readFileSync(LEDGER_PATH, 'utf8').replace(/^\uFEFF/, '');
const lines = ledgerRaw.split(/\r?\n/);
const header = lines[0];
if (header !== HEADER) throw new Error(`unexpected ledger header: ${header}`);
const rows = lines.slice(1).filter((l) => l.trim());
const rowKey = (l) => { const c = l.split(','); return `${c[0]}|${c[1]}|${c[2]}`; };
const replaceMap = new Map();
for (const { brief, run, m, abs } of ready) {
  const e = manifestEntry(brief, run, m, statSync(abs).size);
  const line = [brief.app, e.id, e.type, e.file, e.bytes, e.sourceTool, e.toolVersion, e.model, e.workflow, e.prompt, e.seed, e.license, e.createdAt, e.note].map(clean).join(',');
  replaceMap.set(`${brief.app}|${brief.id}|bgm`, line);
}
const outRows = [];
const seen = new Set();
for (const l of rows) {
  const k = rowKey(l);
  if (replaceMap.has(k)) { outRows.push(replaceMap.get(k)); seen.add(k); }
  else outRows.push(l);
}
for (const [k, line] of replaceMap) {
  if (!seen.has(k)) outRows.push(line);
}
writeFileSync(LEDGER_PATH, [HEADER, ...outRows].join('\n') + '\n', 'utf8');

// ---- 3) docs/data/model-licenses.csv 追加 ACE-Step 1.5 相关模型 ----
const modelRaw = readFileSync(MODELS_PATH, 'utf8').replace(/^\uFEFF/, '');
const mLines = modelRaw.split(/\r?\n/);
const mHeader = mLines[0];
const existingFiles = new Set(mLines.slice(1).filter((l) => l.trim()).map((l) => l.split(',')[0]));
const appended = [];
for (const r of modelRows) {
  if (existingFiles.has(r[0])) continue;
  appended.push(r.join(','));
}
if (appended.length) {
  const body = [...mLines.filter((l, i) => i === 0 || l.trim()), ...appended].join('\n') + '\n';
  writeFileSync(MODELS_PATH, body, 'utf8');
}

console.log(`[audio-apply] entries=${touchedEntries} apps=${byApp.size} ledgerRows=${outRows.length} modelRowsAppended=${appended.length}`);
if (errors.length) {
  console.error(`[audio-apply] partial: ${errors.length} issues:\n` + errors.slice(0, 20).join('\n'));
  process.exitCode = 2;
}
