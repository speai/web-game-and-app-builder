#!/usr/bin/env node
/**
 * 引擎快捷命令：在 engines/2d 与 engines/3d 上跑同一条 npm 脚本，或查看两边状态。
 *
 *   node scripts/engines.mjs status      查看版本 / HEAD / 未提交改动数
 *   node scripts/engines.mjs typecheck   两边依次跑 npm run typecheck
 *   node scripts/engines.mjs test        两边依次跑 npm run test
 *   node scripts/engines.mjs <脚本名>    跑任意同名 npm script（先 2D 后 3D）
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENGINES = [
  { id: '2d', dir: join(ROOT, 'engines', '2d') },
  { id: '3d', dir: join(ROOT, 'engines', '3d') },
];

const cmd = process.argv[2] ?? 'status';

function git(dir, args) {
  try {
    return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

if (cmd === 'status') {
  for (const { id, dir } of ENGINES) {
    if (!existsSync(join(dir, 'package.json'))) {
      console.log(`[${id}] 目录缺失：${dir}`);
      continue;
    }
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    const head = git(dir, ['log', '-1', '--format=%h %cs %s']) ?? '(无 git)';
    const st = git(dir, ['status', '--porcelain']);
    const dirty = st ? st.split('\n').filter(Boolean).length : 0;
    console.log(`[${id}] ${pkg.name}@${pkg.version}`);
    console.log(`     HEAD    ${head}`);
    console.log(`     未提交   ${dirty} 项`);
  }
  process.exit(0);
}

let failed = false;
for (const { id, dir } of ENGINES) {
  console.log(`\n=== [${id}] npm run ${cmd} ===`);
  const r = spawnSync('npm', ['run', cmd], {
    cwd: dir,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (r.status !== 0) {
    failed = true;
    console.error(`✗ [${id}] npm run ${cmd} 退出码 ${r.status}`);
  }
}
process.exit(failed ? 1 : 0);
