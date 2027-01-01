#!/usr/bin/env node
// 驱动本地 Blender 无头导出 GLB（封装 tools/blender/export.py）。
// 用法：
//   node scripts/assets-blender.mjs --demo --out docs/probes/x.glb --stats-out docs/probes/x.stats.json
//   node scripts/assets-blender.mjs --in assets-src/<slug>/blender/x.blend --out apps/<slug>/public/assets/models/x.glb \
//        [--engine cycles --samples 64 --device gpu] [--keep-cameras] [--keep-lights] [--blender <exe>] [--timeout-ms 600000]

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_BLENDER = 'C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe';

function parseArgs(argv) {
  const out = { timeoutMs: 600000 };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`missing value for ${a}`);
      return v;
    };
    if (a === '--in') out.inBlend = next();
    else if (a === '--out') out.out = next();
    else if (a === '--stats-out') out.statsOut = next();
    else if (a === '--demo') out.demo = true;
    else if (a === '--engine') out.engine = next();
    else if (a === '--samples') out.samples = Number(next());
    else if (a === '--device') out.device = next();
    else if (a === '--keep-cameras') out.keepCameras = true;
    else if (a === '--keep-lights') out.keepLights = true;
    else if (a === '--blender') out.blender = next();
    else if (a === '--timeout-ms') out.timeoutMs = Number(next());
    else if (a === '--help' || a === '-h') out.help = true;
    else throw new Error(`unknown argument: ${a}`);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
if (args.help) {
  console.log('usage: node scripts/assets-blender.mjs (--demo | --in <blend>) --out <glb> [--stats-out <json>] [--engine eevee|cycles] [--samples N] [--device auto|gpu|cpu] [--keep-cameras] [--keep-lights] [--blender <exe>] [--timeout-ms MS]');
  process.exit(0);
}

try {
  if (!args.out) throw new Error('--out is required');
  if (!args.demo && !args.inBlend) throw new Error('either --demo or --in <blend> is required');
  if (args.demo && args.inBlend) throw new Error('--demo and --in are mutually exclusive');

  const blender = resolve(args.blender ?? process.env.BLENDER_BIN ?? DEFAULT_BLENDER);
  if (!existsSync(blender)) throw new Error(`Blender executable not found: ${blender}`);
  if (args.inBlend && !existsSync(resolve(args.inBlend))) throw new Error(`blend file not found: ${resolve(args.inBlend)}`);

  const outPath = resolve(args.out);
  mkdirSync(dirname(outPath), { recursive: true });

  const scriptArgs = ['--out', outPath];
  if (args.demo) scriptArgs.push('--demo');
  if (args.inBlend) scriptArgs.push('--in', resolve(args.inBlend));
  if (args.statsOut) scriptArgs.push('--stats-out', resolve(args.statsOut));
  if (args.engine) scriptArgs.push('--engine', args.engine);
  if (Number.isFinite(args.samples)) scriptArgs.push('--samples', String(args.samples));
  if (args.device) scriptArgs.push('--device', args.device);
  if (args.keepCameras) scriptArgs.push('--keep-cameras');
  if (args.keepLights) scriptArgs.push('--keep-lights');

  const exportScript = join(root, 'tools', 'blender', 'export.py');
  const started = Date.now();
  const result = spawnSync(
    blender,
    ['-b', '--factory-startup', '--python', exportScript, '--', ...scriptArgs],
    { encoding: 'utf8', timeout: args.timeoutMs, maxBuffer: 64 * 1024 * 1024 },
  );
  const wallMs = Date.now() - started;

  const stdout = result.stdout ?? '';
  const stderr = result.stderr ?? '';
  if (result.error) throw result.error;
  if (result.status !== 0) {
    console.error(stderr.slice(-4000));
    console.error(stdout.slice(-2000));
    throw new Error(`Blender exited with code ${result.status}`);
  }
  if (!existsSync(outPath)) throw new Error(`Blender finished but GLB was not created: ${outPath}`);
  const glbBytes = statSync(outPath).size;
  if (glbBytes <= 0) throw new Error(`GLB is empty: ${outPath}`);

  let stats = null;
  if (args.statsOut && existsSync(resolve(args.statsOut))) {
    stats = JSON.parse(readFileSync(resolve(args.statsOut), 'utf8'));
  } else {
    const marker = stdout.indexOf('[blender-export] ');
    if (marker >= 0) {
      const line = stdout.slice(marker + '[blender-export] '.length).split(/\r?\n/)[0];
      stats = JSON.parse(line);
    }
  }

  const summary = {
    ok: true,
    blender,
    out: outPath,
    bytes: glbBytes,
    wallMs,
    blenderVersion: stats?.blenderVersion ?? null,
    totalVertices: stats?.totalVertices ?? null,
    totalTriangles: stats?.totalTriangles ?? null,
    objectsByType: stats?.objectsByType ?? null,
    statsFile: args.statsOut ? resolve(args.statsOut) : null,
    stderrTail: stderr.trim().split(/\r?\n/).slice(-3),
  };
  console.log(JSON.stringify(summary, null, 2));
} catch (err) {
  console.error(`[assets-blender] ERROR: ${err?.message ?? err}`);
  process.exit(1);
}