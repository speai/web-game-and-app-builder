#!/usr/bin/env node
// 跑一个 ComfyUI API 格式 workflow 的单张出图任务：
// 读取 workflow → 按参数改 inputs（seed / prompt / 尺寸 / filename_prefix / 额外 overrides）→ POST /prompt → 轮询 /history → GET /view 保存到 --out。
// 用法：
//   node tools/comfy/workflow-job.mjs --workflow tools/comfy/workflows/probe-text-to-image.json \
//     --out docs/probes/2026-12-27-comfy-probe.png [--seed 20261227] [--prompt-text "…"] \
//     [--prefix games3d/probe] [--width 1024 --height 1024] [--overrides-json '{"5":{"text":"…"}}'] \
//     [--base-url http://127.0.0.1:8188] [--timeout-ms 600000] [--poll-ms 1000]
// 成功：stdout 只输出一个 JSON；失败：stderr 输出错误，退出码 1。

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
  ComfyClient,
  DEFAULT_BASE_URL,
  applyOverrides,
  loadWorkflowJson,
  normalizeBaseUrl,
} from './comfy_client.mjs';
import { assertWorkflowModelsApproved, loadModelPolicy } from './model_policy.mjs';

function parseArgs(argv) {
  const out = { pollMs: 1000, timeoutMs: 600000 };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`missing value for ${a}`);
      return v;
    };
    if (a === '--workflow') out.workflow = next();
    else if (a === '--out') out.out = next();
    else if (a === '--seed') out.seed = Number(next());
    else if (a === '--prompt-text') out.promptText = next();
    else if (a === '--prefix') out.prefix = next();
    else if (a === '--width') out.width = Number(next());
    else if (a === '--height') out.height = Number(next());
    else if (a === '--overrides-json') out.overridesJson = next();
    else if (a === '--base-url') out.baseUrl = next();
    else if (a === '--timeout-ms') out.timeoutMs = Number(next());
    else if (a === '--poll-ms') out.pollMs = Number(next());
    else if (a === '--help' || a === '-h') out.help = true;
    else throw new Error(`unknown argument: ${a}`);
  }
  return out;
}

/** 按 class_type 生成 overrides：KSampler.seed / 首个 CLIPTextEncode.text / SaveImage.filename_prefix / 首个 LatentImage 尺寸 */
export function buildOverrides(workflow, opts) {
  const overrides = {};
  const patch = (nodeId, key, value) => {
    overrides[nodeId] = overrides[nodeId] ?? {};
    overrides[nodeId][key] = value;
  };
  let textPatched = false;
  for (const [id, node] of Object.entries(workflow)) {
    const cls = node.class_type;
    const inputs = node.inputs ?? {};
    if (cls === 'KSampler' && opts.seed !== undefined) patch(id, 'seed', opts.seed);
    if (cls === 'CLIPTextEncode' && typeof opts.promptText === 'string' && typeof inputs.text === 'string' && !textPatched) {
      patch(id, 'text', opts.promptText);
      textPatched = true;
    }
    if (cls === 'SaveImage' && typeof opts.prefix === 'string') patch(id, 'filename_prefix', opts.prefix);
    if ((cls === 'EmptySD3LatentImage' || cls === 'EmptyLatentImage') && (opts.width !== undefined || opts.height !== undefined)) {
      if (opts.width !== undefined) patch(id, 'width', opts.width);
      if (opts.height !== undefined) patch(id, 'height', opts.height);
    }
  }
  if (opts.overridesJson) {
    const extra = JSON.parse(opts.overridesJson);
    for (const [nodeId, p] of Object.entries(extra)) {
      overrides[nodeId] = { ...(overrides[nodeId] ?? {}), ...p };
    }
  }
  return overrides;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log('usage: node tools/comfy/workflow-job.mjs --workflow <json> --out <png> [--seed N] [--prompt-text TEXT] [--prefix P] [--width W --height H] [--overrides-json JSON] [--base-url URL] [--timeout-ms MS] [--poll-ms MS]');
    return;
  }
  if (!opts.workflow) throw new Error('--workflow is required');
  if (!opts.out) throw new Error('--out is required');
  if (opts.seed !== undefined && !Number.isInteger(opts.seed)) throw new Error('--seed must be an integer');
  if (opts.width !== undefined && (!Number.isInteger(opts.width) || opts.width <= 0)) throw new Error('--width must be a positive integer');
  if (opts.height !== undefined && (!Number.isInteger(opts.height) || opts.height <= 0)) throw new Error('--height must be a positive integer');

  const started = Date.now();
  const baseUrl = normalizeBaseUrl(opts.baseUrl ?? process.env.COMFYUI_BASE_URL ?? DEFAULT_BASE_URL);
  const workflowPath = resolve(opts.workflow);
  const workflow = loadWorkflowJson(workflowPath);
  // 模型许可门禁（默认拒绝）：引用未登记或非商用 / 研究许可模型时，在提交 ComfyUI 之前就失败。
  // overrides 可能改模型文件名，所以改完后再校验一次最终 prompt。
  const policy = loadModelPolicy();
  assertWorkflowModelsApproved(workflow, policy, opts.workflow);
  const overrides = buildOverrides(workflow, opts);
  const prompt = applyOverrides(workflow, overrides);
  const modelRefs = assertWorkflowModelsApproved(prompt, policy, `${opts.workflow} (after overrides)`);

  const client = new ComfyClient({ baseUrl });
  const stats = await client.systemStats(5000);
  const submitted = await client.submitPrompt(prompt, { timeoutMs: 30000 });
  const result = await client.waitForOutputs(submitted.promptId, {
    timeoutMs: opts.timeoutMs,
    pollIntervalMs: opts.pollMs,
  });
  if (result.images.length === 0) {
    throw new Error(`prompt ${submitted.promptId} finished without any output images`);
  }
  const image = result.images.find((img) => img.type === 'output') ?? result.images[0];
  const bytes = await client.downloadImage(image);
  const outPath = resolve(opts.out);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, bytes);

  const summary = {
    ok: true,
    baseUrl,
    workflow: opts.workflow,
    models: [...new Set(modelRefs.map((ref) => ref.file))],
    promptId: submitted.promptId,
    comfyuiVersion: stats?.system?.comfyui_version ?? null,
    device: stats?.devices?.[0]?.name ?? null,
    seed: opts.seed ?? null,
    promptText: opts.promptText ?? null,
    overrides,
    image,
    output: outPath,
    bytes: bytes.length,
    queueWaitAndRunMs: result.elapsedMs,
    polls: result.polls,
    totalMs: Date.now() - started,
  };
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(`[comfy workflow-job] ERROR: ${err?.stack ?? err}`);
  process.exit(1);
});