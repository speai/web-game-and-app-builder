#!/usr/bin/env node
// hop-platform ComfyUI 批量出图：按 jobs/comfy-jobs.json 逐张调用 scripts/assets-comfy.mjs（单张失败不拖垮整批，记录到 jobs.json）。
// 用法：node scripts/hop-platform-comfy.mjs [--only id1,id2] [--force] [--dry]

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const specPath = join(root, 'assets-src', 'hop-platform', 'comfy', 'jobs', 'comfy-jobs.json');
const summaryPath = join(root, 'assets-src', 'hop-platform', 'comfy', 'jobs', 'jobs.json');

const argv = process.argv.slice(2);
const only = new Set();
let force = false;
let dry = false;
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === '--only') for (const id of String(argv[++i] ?? '').split(',').filter(Boolean)) only.add(id);
  else if (argv[i] === '--force') force = true;
  else if (argv[i] === '--dry') dry = true;
  else throw new Error(`unknown argument: ${argv[i]}`);
}

const spec = JSON.parse(readFileSync(specPath, 'utf8'));
let summary = { jobs: [] };
if (existsSync(summaryPath)) {
  try {
    summary = JSON.parse(readFileSync(summaryPath, 'utf8'));
  } catch {
    summary = { jobs: [] };
  }
}
const byId = new Map((summary.jobs ?? []).map((j) => [j.id, j]));

let failed = 0;
for (const job of spec.jobs) {
  if (only.size > 0 && !only.has(job.id)) continue;
  const outAbs = resolve(root, job.out);
  const statsRel = `assets-src/hop-platform/comfy/jobs/${job.id}.json`;
  const statsAbs = resolve(root, statsRel);
  const existing = byId.get(job.id);
  if (!force && existing?.ok === true && existsSync(outAbs)) {
    console.log(`[hop-platform-comfy] skip ${job.id} (already ok, ${existing.bytes} B)`);
    continue;
  }
  if (dry) {
    console.log(`[hop-platform-comfy] would run ${job.id} -> ${job.out}`);
    continue;
  }
  const args = [
    join(root, 'scripts', 'assets-comfy.mjs'),
    '--workflow', resolve(root, spec.workflow),
    '--out', outAbs,
    '--seed', String(job.seed),
    '--prefix', job.prefix,
    '--width', String(job.width),
    '--height', String(job.height),
    '--stats-out', statsAbs,
    '--timeout-ms', '900000',
    '--poll-ms', '1000',
    '--prompt-text', job.prompt,
  ];
  const started = Date.now();
  console.log(`[hop-platform-comfy] run ${job.id} (${job.width}x${job.height}, seed ${job.seed}) ...`);
  const res = spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 1020000, maxBuffer: 64 * 1024 * 1024 });
  const wallMs = Date.now() - started;
  let stats = null;
  if (existsSync(statsAbs)) {
    try {
      stats = JSON.parse(readFileSync(statsAbs, 'utf8'));
    } catch {
      stats = null;
    }
  }
  const ok = res.status === 0 && existsSync(outAbs) && statSync(outAbs).size > 0;
  if (!ok) {
    failed += 1;
    console.error(`[hop-platform-comfy] FAIL ${job.id} (${wallMs} ms): ${(res.stderr || res.stdout || '').trim().slice(-600)}`);
  } else {
    console.log(`[hop-platform-comfy] ok ${job.id}: ${statSync(outAbs).size} B in ${wallMs} ms`);
  }
  byId.set(job.id, {
    id: job.id,
    ok,
    out: job.out,
    seed: job.seed,
    width: job.width,
    height: job.height,
    workflow: spec.workflow,
    models: ['z_image_turbo_int8_convrot.safetensors', 'qwen_3_4b.safetensors', 'ae.safetensors'],
    use: job.use,
    bytes: existsSync(outAbs) ? statSync(outAbs).size : 0,
    wallMs,
    completedAt: new Date().toISOString(),
    serverRunMs: stats?.queueWaitAndRunMs ?? null,
    error: ok ? undefined : String((res.stderr || res.stdout || '').trim().slice(-800)),
  });
  summary = { note: spec.note, workflow: spec.workflow, jobs: spec.jobs.map((j) => byId.get(j.id)).filter(Boolean) };
  writeFileSync(summaryPath, JSON.stringify(summary, null, 2) + '\n', 'utf8');
}
console.log(`[hop-platform-comfy] done; failed=${failed}`);
if (failed > 0) process.exit(1);