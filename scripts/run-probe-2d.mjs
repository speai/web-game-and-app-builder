#!/usr/bin/env node
/** 用本地 esbuild 把 scripts/probe-2d-exports.ts 打成 ESM 后执行（Typescript 探针无需额外运行时）。 */
import { mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(ROOT, 'node_modules', '.cache');
const outFile = join(outDir, 'probe-2d-exports.mjs');
mkdirSync(outDir, { recursive: true });
const esbuild = join(ROOT, 'node_modules', 'esbuild', 'bin', 'esbuild');
const b = spawnSync(process.execPath, [esbuild, join(ROOT, 'scripts', 'probe-2d-exports.ts'), '--bundle', '--platform=node', '--format=esm', '--target=node22', `--outfile=${outFile}`], { cwd: ROOT, stdio: 'inherit', encoding: 'utf8' });
if (b.error) console.error(b.error);
if (b.status !== 0) process.exit(b.status ?? 1);
const r = spawnSync(process.execPath, [outFile], { cwd: ROOT, stdio: 'inherit', encoding: 'utf8', env: { ...process.env, SPECFORGE_ROOT: ROOT } });
process.exit(r.status ?? 1);
