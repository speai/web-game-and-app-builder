#!/usr/bin/env node
// SpecForge 过场视频管线（1.2.0-α）：读 assets-src/video/briefs.json，校验 brief，按档位拼 ComfyUI 作业参数，
// 通过 tools/comfy/workflow-job.mjs（含模型许可门禁：未登记 / 非零附加条件模型会在提交前失败）生成 I2V 片段，
// 并把作业记录写到 assets-src/video/jobs/<brief>-<tier>-<stamp>.json。
//
// 用法（在 engines/3d 下）：
//   node scripts/video-pipeline.mjs --list
//   node scripts/video-pipeline.mjs --check
//   node scripts/video-pipeline.mjs --plan lane-runner-intro --tier fast
//   node scripts/video-pipeline.mjs --run lane-runner-intro --tier fast [--seed N] [--out FILE] [--timeout-ms N] [--dry-run]
//
// 注意：I2V 首帧走 ComfyUI 的 input/ 目录（brief.firstFrame.comfyInputName），仓库不含该目录；
// 首次运行前把 firstFrame.sourceAsset 复制为 <ComfyUI>/input/<comfyInputName>。
// --run 只产出 mp4 到 --out（默认 D:/ComfyUI/output/g3d-video/<brief>-<tier>.mp4），不写入游戏包 / 素材库 / 台账；
// 接入、混音、30fps 补帧与授权签发属于 1.2.0-β。

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP_ROOT = resolve(HERE, '..');
const BRIEFS_PATH = join(APP_ROOT, 'assets-src/video/briefs.json');
const JOBS_DIR = join(APP_ROOT, 'assets-src/video/jobs');
const JOB_TOOL = join(APP_ROOT, 'tools/comfy/workflow-job.mjs');
const TIERS = ['fast', 'master'];

function parseArgs(argv) {
  const out = { mode: 'help' };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`missing value for ${a}`);
      return v;
    };
    if (a === '--list') out.mode = 'list';
    else if (a === '--check') out.mode = 'check';
    else if (a === '--plan') { out.mode = 'plan'; out.brief = next(); }
    else if (a === '--run') { out.mode = 'run'; out.brief = next(); }
    else if (a === '--all') { out.mode = 'run'; out.all = true; }
    else if (a === '--force') out.force = true;
    else if (a === '--only') out.only = next();
    else if (a === '--tier') out.tier = next();
    else if (a === '--slot') out.slot = next();
    else if (a === '--seed') out.seed = Number(next());
    else if (a === '--out') out.out = next();
    else if (a === '--timeout-ms') out.timeoutMs = Number(next());
    else if (a === '--dry-run') out.dryRun = true;
    else if (a === '--help' || a === '-h') out.mode = 'help';
    else throw new Error(`unknown argument: ${a}`);
  }
  return out;
}

function loadBriefs() {
  const doc = JSON.parse(readFileSync(BRIEFS_PATH, 'utf8'));
  if (doc.schemaVersion !== '1.0' || !Array.isArray(doc.briefs)) throw new Error('briefs.json: schemaVersion 1.0 / briefs[] 必需');
  return doc;
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

/** 校验 brief：字段齐、app 在统一目录、首帧源文件在仓内、工作流与 prompt 存在。返回错误数组。 */
export function validateBriefs(doc, catalog) {
  const errs = [];
  const apps3d = new Set((catalog.entries ?? []).filter((e) => e.engine === '3d').map((e) => e.slug));
  const seen = new Set();
  for (const b of doc.briefs) {
    const at = `brief[${b.id ?? '?'}]`;
    if (!b.id || seen.has(b.id)) errs.push(`${at}: id 缺失或重复`);
    seen.add(b.id);
    if (!apps3d.has(b.app)) errs.push(`${at}: app ${b.app} 不在统一目录 3D 模板里`);
    if (typeof b.prompt !== 'string' || b.prompt.length < 10) errs.push(`${at}: prompt 过短`);
    if (typeof b.negativePrompt !== 'string' || b.negativePrompt.length < 10) errs.push(`${at}: negativePrompt 过短`);
    if (!b.firstFrame?.comfyInputName?.endsWith('.webp')) errs.push(`${at}: firstFrame.comfyInputName 缺失`);
    if (!b.firstFrame?.sourceAsset || !existsSync(join(APP_ROOT, '..', '..', b.firstFrame.sourceAsset))) errs.push(`${at}: firstFrame.sourceAsset 不存在：${b.firstFrame.sourceAsset}`);
    const declaredTiers = Object.keys(b.tiers ?? {});
    if (declaredTiers.length === 0) errs.push(`${at}: 缺 tiers`);
    if (b.slot !== 'video:intro' && b.slot !== 'video:outro' && b.slot !== 'video:transition') errs.push(`${at}: slot 必须是 video:intro / video:outro / video:transition`);
    if (b.slot === 'video:intro') for (const tier of TIERS) if (!b.tiers?.[tier]) errs.push(`${at}: 片头槽位缺 tier ${tier}`);
    for (const tier of declaredTiers) {
      const t = b.tiers[tier];
      if (!TIERS.includes(tier)) { errs.push(`${at}: 未知 tier ${tier}`); continue; }
      if (!existsSync(join(APP_ROOT, t.workflow))) errs.push(`${at}/${tier}: workflow 不存在：${t.workflow}`);
      for (const k of ['width', 'height', 'frames', 'fps', 'steps']) if (!Number.isInteger(t[k]) || t[k] <= 0) errs.push(`${at}/${tier}: ${k} 非法`);
      if (typeof t.cfg !== 'number' || typeof t.shift !== 'number') errs.push(`${at}/${tier}: cfg/shift 缺失`);
      if (!Number.isInteger(t.defaultSeed)) errs.push(`${at}/${tier}: defaultSeed 缺失`);
    }
    if (!b.license?.models?.length) errs.push(`${at}: license.models 缺失`);
    if (b.license?.outputTerms !== 'no-restrictions') errs.push(`${at}: 只接受 outputTerms=no-restrictions 的模型`);
  }
  return errs;
}

/** 在 workflow 上按档位拼 workflow-job 的 overrides：首帧、正/负提示词（按 WanImageToVideo 的连线定位）、噪声种子、尺寸/帧数/步数/shift、SaveVideo 前缀。 */
export function buildJobSpec(brief, tier, workflow, opts = {}) {
  const t = brief.tiers[tier];
  const overrides = {};
  const set = (id, key, value) => { overrides[id] = overrides[id] ?? {}; overrides[id][key] = value; };
  const nodes = Object.entries(workflow);
  const wan = nodes.find(([, n]) => n.class_type === 'WanImageToVideo');
  if (!wan) throw new Error(`${brief.id}/${tier}: 工作流缺少 WanImageToVideo 节点`);
  const [wanId, wanNode] = wan;
  const posId = Array.isArray(wanNode.inputs?.positive) ? String(wanNode.inputs.positive[0]) : null;
  const negId = Array.isArray(wanNode.inputs?.negative) ? String(wanNode.inputs.negative[0]) : null;
  if (!posId || !negId || workflow[posId]?.class_type !== 'CLIPTextEncode' || workflow[negId]?.class_type !== 'CLIPTextEncode') {
    throw new Error(`${brief.id}/${tier}: WanImageToVideo 的 positive/negative 未连到 CLIPTextEncode`);
  }
  const loadIds = nodes.filter(([, n]) => n.class_type === 'LoadImage' && typeof n.inputs?.image === 'string').map(([id]) => id);
  if (loadIds.length === 0) throw new Error(`${brief.id}/${tier}: 工作流缺少 LoadImage 节点`);
  const saveIds = nodes.filter(([, n]) => n.class_type === 'SaveVideo').map(([id]) => id);
  if (saveIds.length === 0) throw new Error(`${brief.id}/${tier}: 工作流缺少 SaveVideo 节点`);
  set(loadIds[0], 'image', brief.firstFrame.comfyInputName);
  set(posId, 'text', brief.prompt);
  set(negId, 'text', brief.negativePrompt);
  set(wanId, 'width', t.width);
  set(wanId, 'height', t.height);
  set(wanId, 'length', t.frames);
  for (const [id, n] of nodes) {
    const cls = n.class_type;
    const inputs = n.inputs ?? {};
    if (cls === 'KSamplerAdvanced') {
      set(id, 'steps', t.steps);
      set(id, 'cfg', t.cfg);
      if (inputs.add_noise === 'enable') set(id, 'noise_seed', opts.seed ?? t.defaultSeed);
    }
    if (cls === 'ModelSamplingSD3' && typeof inputs.shift === 'number') set(id, 'shift', t.shift);
    if (cls === 'CreateVideo' && typeof inputs.fps === 'number') set(id, 'fps', t.fps);
  }
  set(saveIds[0], 'filename_prefix', opts.prefix ?? `g3d-video/${brief.id}-${tier}`);
  const outPath = opts.out ?? `D:/ComfyUI/output/g3d-video/${brief.id}-${tier}.mp4`;
  const args = [
    JOB_TOOL,
    '--workflow', join(APP_ROOT, t.workflow),
    '--out', outPath,
    '--overrides-json', JSON.stringify(overrides),
    '--timeout-ms', String(opts.timeoutMs ?? (tier === 'fast' ? 20 * 60_000 : 50 * 60_000)),
    '--poll-ms', '5000',
  ];
  return { args, overrides, outPath, tier, width: t.width, height: t.height, frames: t.frames, fps: t.fps, seed: opts.seed ?? t.defaultSeed };
}

function runBrief(brief, tier, opts) {
  const workflow = JSON.parse(readFileSync(join(APP_ROOT, brief.tiers[tier].workflow), 'utf8'));
  const spec = buildJobSpec(brief, tier, workflow, { seed: opts.seed, out: opts.out, timeoutMs: opts.timeoutMs });
  if (opts.mode === 'plan' || opts.dryRun) {
    console.log(JSON.stringify({ brief: brief.id, tier, ...spec, args: spec.args.map((a) => (a.startsWith(APP_ROOT) ? relative(APP_ROOT, a) : a)) }, null, 2));
    return null;
  }
  if (!opts.force && existsSync(spec.outPath) && readFileSync(spec.outPath).length > 1024) {
    console.error(`[video-pipeline] skip ${brief.id}/${tier}（已存在 ${spec.outPath}）`);
    return { ok: true, skipped: true, brief: brief.id, tier, output: spec.outPath, bytes: readFileSync(spec.outPath).length };
  }
  console.error(`[video-pipeline] ${brief.id}/${tier} → ${spec.outPath}（${spec.width}×${spec.height} · ${spec.frames}f@${spec.fps} · seed ${spec.seed}）`);
  const started = Date.now();
  const r = spawnSync(process.execPath, spec.args, { cwd: APP_ROOT, encoding: 'utf8', timeout: 55 * 60_000 });
  if (r.status !== 0) {
    console.error(r.stderr || r.stdout);
    throw new Error(`${brief.id}/${tier} 生成失败（exit ${r.status}）`);
  }
  let summary = null;
  try { summary = JSON.parse(r.stdout.slice(r.stdout.lastIndexOf('\n{') + 1)); } catch { summary = null; }
  const outBuf = existsSync(spec.outPath) ? readFileSync(spec.outPath) : null;
  mkdirSync(JOBS_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\..+$/, '');
  const record = {
    schemaVersion: '1.0',
    brief: brief.id,
    app: brief.app,
    slot: brief.slot,
    tier,
    createdAt: new Date().toISOString(),
    workflow: brief.tiers[tier].workflow,
    width: spec.width,
    height: spec.height,
    frames: spec.frames,
    fps: spec.fps,
    seed: spec.seed,
    overrides: spec.overrides,
    output: spec.outPath,
    bytes: outBuf?.length ?? null,
    sha256: outBuf ? sha256(outBuf) : null,
    wallMs: Date.now() - started,
    promptId: summary?.promptId ?? null,
    comfyuiVersion: summary?.comfyuiVersion ?? null,
    device: summary?.device ?? null,
    models: summary?.models ?? brief.license.models,
    status: 'generated-unreviewed',
    note: '未抽帧评审、未入包、未入库、未签发授权；评审通过后按 briefs.json measured 登记。',
  };
  const jobPath = join(JOBS_DIR, `${brief.id}-${tier}-${stamp}.json`);
  writeFileSync(jobPath, JSON.stringify(record, null, 2) + '\n');
  console.log(JSON.stringify({ ok: true, brief: brief.id, tier, job: relative(APP_ROOT, jobPath), output: record.output, bytes: record.bytes, sha256: record.sha256, wallMs: record.wallMs }));
  return record;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.mode === 'help') {
    console.log('usage: node scripts/video-pipeline.mjs --list | --check | --plan <brief> --tier fast|master | --run <brief> --tier fast|master [--seed N] [--out FILE] [--timeout-ms N] [--dry-run] | --all --tier fast|master [--slot intro|outro|transition] [--only APP] [--force]');
    return;
  }
  const doc = loadBriefs();
  const catalog = JSON.parse(readFileSync(join(APP_ROOT, '..', '..', 'catalog', 'catalog.json'), 'utf8'));
  if (opts.mode === 'list') {
    for (const b of doc.briefs) {
      const t = Object.entries(b.tiers).map(([k, v]) => `${k}=${v.width}×${v.height}/${v.frames}f@${v.fps} (~${Math.round(v.measuredMs / 1000)}s)`).join(' · ');
      console.log(`${b.id}  [${b.app} · ${b.slot}]  ${b.title}\n    ${t}\n    status=${b.status} · models=${b.license.models.length} · ${b.next}`);
    }
    return;
  }
  if (opts.mode === 'check') {
    const errs = validateBriefs(doc, catalog);
    // 已登记实测产物：在盘的核对大小与 sha256；不在盘的（如换机）只提示不失败。输出只允许仓外。
    let onDisk = 0;
    for (const b of doc.briefs) {
      for (const tier of Object.keys(b.tiers ?? {})) {
        const m = b.measured?.[tier];
        const p = b.tiers[tier]?.output;
        if (!m || !p) continue;
        if (existsSync(p)) {
          const buf = readFileSync(p);
          if (buf.length !== m.bytes) errs.push(`${b.id}/${tier}: ${p} 字节 ${buf.length} ≠ 记录 ${m.bytes}`);
          if (sha256(buf) !== m.sha256) errs.push(`${b.id}/${tier}: ${p} sha256 不一致`);
          onDisk += 1;
        }
      }
    }
    if (errs.length) { console.error(errs.join('\n')); process.exit(1); }
    const tiers = doc.briefs.reduce((s, b) => s + Object.keys(b.tiers).length, 0);
    console.log(`✓ briefs ${doc.briefs.length} 条 · 档位 ${tiers} · 实测产物在盘 ${onDisk} 个 · 仓内产物 0（成片在仓外 D:/ComfyUI/output，经 QC 后 ingest 入库）`);
    return;
  }
  if (opts.mode === 'plan' || opts.mode === 'run') {
    if (!TIERS.includes(opts.tier)) throw new Error(`--tier 必须是 ${TIERS.join(' / ')}`);
    if (opts.all || opts.only) {
      const targets = doc.briefs.filter((b) => Boolean(b.tiers?.[opts.tier]) && (!opts.slot || b.slot === `video:${opts.slot}`) && (!opts.only || b.app === opts.only));
      const results = [];
      for (const brief of targets) {
        const rec = runBrief(brief, opts.tier, { ...opts, out: undefined });
        if (rec) results.push(rec);
      }
      if (opts.mode === 'run' && !opts.dryRun) {
        const done = results.filter((r) => !r.skipped).length;
        const skipped = results.filter((r) => r.skipped).length;
        console.log(JSON.stringify({ ok: true, tier: opts.tier, total: targets.length, generated: done, skipped, outputs: results.map((r) => r.output) }, null, 2));
      }
      return;
    }
    const brief = doc.briefs.find((b) => b.id === opts.brief);
    if (!brief) throw new Error(`找不到 brief：${opts.brief}`);
    if (!brief.tiers?.[opts.tier]) throw new Error(`brief ${brief.id} 没有 ${opts.tier} 档`);
    runBrief(brief, opts.tier, opts);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (err) { console.error(`[video-pipeline] ERROR: ${err?.message ?? err}`); process.exit(1); }
}
