#!/usr/bin/env node
// 封装 ComfyUI 探活（tools/comfy/probe.mjs）与单张出图（tools/comfy/workflow-job.mjs）。
// 用法：
//   node scripts/assets-comfy.mjs --probe [--stats-out docs/probes/x.server.json] [--base-url http://127.0.0.1:8188]
//   node scripts/assets-comfy.mjs --workflow tools/comfy/workflows/probe-text-to-image.json \
//        --out docs/probes/x.png --stats-out docs/probes/x.stats.json [--seed N] [--prompt-text "…"] \
//        [--prefix games3d/probe] [--width 1024 --height 1024] [--overrides-json '{"5":{"text":"…"}}'] \
//        [--base-url http://127.0.0.1:8188] [--timeout-ms 600000] [--poll-ms 1000]

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`missing value for ${a}`);
      return v;
    };
    if (a === '--probe') out.probe = true;
    else if (a === '--workflow') out.workflow = next();
    else if (a === '--out') out.out = next();
    else if (a === '--stats-out') out.statsOut = next();
    else if (a === '--seed') out.seed = next();
    else if (a === '--prompt-text') out.promptText = next();
    else if (a === '--prefix') out.prefix = next();
    else if (a === '--width') out.width = next();
    else if (a === '--height') out.height = next();
    else if (a === '--overrides-json') out.overridesJson = next();
    else if (a === '--base-url') out.baseUrl = next();
    else if (a === '--timeout-ms') out.timeoutMs = next();
    else if (a === '--poll-ms') out.pollMs = next();
    else if (a === '--help' || a === '-h') out.help = true;
    else throw new Error(`unknown argument: ${a}`);
  }
  return out;
}

function runNode(scriptRel, args, timeoutMs = 900000) {
  const started = Date.now();
  const result = spawnSync(process.execPath, [join(root, scriptRel), ...args], {
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: 32 * 1024 * 1024,
  });
  return { result, wallMs: Date.now() - started };
}

function parseJsonStdout(stdout) {
  const text = (stdout ?? '').trim();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    const first = text.indexOf('{');
    const last = text.lastIndexOf('}');
    if (first >= 0 && last > first) {
      try {
        return JSON.parse(text.slice(first, last + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

function writeStats(statsOut, payload) {
  if (!statsOut) return null;
  const p = resolve(statsOut);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  return p;
}

const args = parseArgs(process.argv.slice(2));
if (args.help) {
  console.log('usage: node scripts/assets-comfy.mjs --probe [--base-url URL] [--stats-out JSON] | --workflow <json> --out <png> [--seed N] [--prompt-text TEXT] [--prefix P] [--width W --height H] [--stats-out JSON]');
  process.exit(0);
}

try {
  if (args.probe) {
    const toolArgs = [];
    if (args.baseUrl) toolArgs.push('--base-url', args.baseUrl);
    const { result, wallMs } = runNode('tools/comfy/probe.mjs', toolArgs);
    const parsed = parseJsonStdout(result.stdout);
    const payload = parsed ?? {
      ok: false,
      error: result.stderr?.trim() || `probe exited with code ${result.status}`,
    };
    payload.wallMs = wallMs;
    payload.checkedAt = new Date().toISOString();
    const statsFile = writeStats(args.statsOut, payload);
    console.log(JSON.stringify({ ...payload, statsFile }, null, 2));
    if (!payload.ok) process.exit(1);
  } else {
    if (!args.workflow) throw new Error('--workflow is required (or use --probe)');
    if (!args.out) throw new Error('--out is required');
    const toolArgs = ['--workflow', resolve(args.workflow), '--out', resolve(args.out)];
    for (const key of ['seed', 'promptText', 'prefix', 'width', 'height', 'overridesJson', 'baseUrl', 'timeoutMs', 'pollMs']) {
      if (args[key] !== undefined) {
        const flag = '--' + key.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
        toolArgs.push(flag, String(args[key]));
      }
    }
    // 子进程超时 = 客户端等待超时 + 120s 余量，避免 workflow-job 还在等时外层先被杀
    const waitMs = Number(args.timeoutMs);
    const childTimeoutMs = Number.isFinite(waitMs) && waitMs > 0 ? waitMs + 120000 : 900000;
    const { result, wallMs } = runNode('tools/comfy/workflow-job.mjs', toolArgs, childTimeoutMs);
    const parsed = parseJsonStdout(result.stdout);
    if (result.status !== 0 || !parsed || parsed.ok !== true) {
      const errorText = (result.stderr ?? '').trim() || (result.stdout ?? '').trim();
      const payload = {
        ok: false,
        workflow: args.workflow,
        out: args.out,
        wallMs,
        exitCode: result.status,
        error: (parsed && parsed.error) || errorText.slice(-3000),
      };
      const statsFile = writeStats(args.statsOut, payload);
      console.error(JSON.stringify({ ...payload, statsFile }, null, 2));
      process.exit(1);
    }
    if (!existsSync(resolve(args.out))) throw new Error(`workflow finished but output file is missing: ${resolve(args.out)}`);
    const payload = { ...parsed, wallMs, statsFile: null };
    payload.statsFile = writeStats(args.statsOut, payload);
    console.log(JSON.stringify(payload, null, 2));
  }
} catch (err) {
  console.error(`[assets-comfy] ERROR: ${err?.message ?? err}`);
  process.exit(1);
}