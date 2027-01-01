#!/usr/bin/env node
// 交付样例统一入口（npm run examples）：对每个已上线旗舰产出 examples/<slug>/ 下的全部可分发形态
//   1) PWA 静态套件 zip（scripts/<slug>-package.mjs，先 vite build）
//   2) 单文件 HTML（scripts/single-file.mjs <slug>，自带 file:// 无头 Edge 实测）
// 末尾列出 examples/<slug>/ 现有产物与体积，并提示预算口径（docs/02 §3.2：zip ≤13/16 MB，单文件 HTML ≤15/20 MB）。
// 用法：node scripts/examples.mjs [--no-build] [--no-verify]

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const args = new Set(process.argv.slice(2));
const MB = 1024 * 1024;

// 已上线旗舰登记表（新旗舰接入时在这里加一行）
const APPS = [
  { slug: 'lane-runner', packageScript: 'lane-runner-package.mjs' },
  { slug: 'tilt-maze', packageScript: 'tilt-maze-package.mjs' },
  { slug: 'whack3d', packageScript: 'whack3d-package.mjs' },
  { slug: 'hoops', packageScript: 'hoops-package.mjs' },
  { slug: 'hop-platform', packageScript: 'hop-platform-package.mjs' },
  { slug: 'match3-3d', packageScript: 'match3-3d-package.mjs' },
  { slug: 'sokoban3d', packageScript: 'sokoban3d-package.mjs' },
  { slug: 'diorama', packageScript: 'diorama-package.mjs' },
  { slug: 'cube-turn', packageScript: 'cube-turn-package.mjs' },
  { slug: 'bowling', packageScript: 'bowling-package.mjs' },
  { slug: 'escape-room', packageScript: 'escape-room-package.mjs' },
  { slug: 'td3d', packageScript: 'td3d-package.mjs' },
  { slug: 'pool3d', packageScript: 'pool3d-package.mjs' },
  { slug: 'golf3d', packageScript: 'golf3d-package.mjs' },
  { slug: 'rhythm3d', packageScript: 'rhythm3d-package.mjs' },
  { slug: 'room-decor', packageScript: 'room-decor-package.mjs' },
  { slug: 'kart-lap', packageScript: 'kart-lap-package.mjs' },
  { slug: 'idle-mine3d', packageScript: 'idle-mine3d-package.mjs' },
  { slug: 'hidden3d', packageScript: 'hidden3d-package.mjs' },
  { slug: 'rogue3d', packageScript: 'rogue3d-package.mjs' },
];

function run(script, extraArgs, label) {
  const t0 = Date.now();
  console.log(`\n[examples] ▶ ${label}（${script} ${extraArgs.join(' ')}）`.trim());
  const res = spawnSync(process.execPath, [join(here, script), ...extraArgs], { cwd: root, stdio: 'inherit' });
  const ms = Date.now() - t0;
  if (res.status !== 0) {
    console.error(`[examples] ✗ ${label} 失败（exit=${res.status}，${ms}ms）`);
    process.exitCode = res.status ?? 1;
    return false;
  }
  console.log(`[examples] ✓ ${label}（${ms}ms）`);
  return true;
}

let failed = 0;
for (const app of APPS) {
  const buildArgs = args.has('--no-build') ? ['--no-build'] : [];
  const okPackage = run(app.packageScript, buildArgs, `${app.slug} · PWA 套件`);
  const singleArgs = [app.slug, ...(args.has('--no-verify') ? ['--no-verify'] : [])];
  const okSingle = run('single-file.mjs', singleArgs, `${app.slug} · 单文件 HTML`);
  if (!okPackage) failed += 1;
  if (!okSingle) failed += 1;

  const dir = join(root, 'examples', app.slug);
  if (existsSync(dir)) {
    console.log(`\n[examples] ${relative(root, dir).replaceAll('\\', '/')}/`);
    for (const f of readdirSync(dir).sort()) {
      const size = statSync(join(dir, f)).size;
      console.log(`  - ${f}  ${(size / MB).toFixed(2)} MB`);
    }
  }
}

console.log(`\n[examples] ${failed === 0 ? 'OK' : 'FAIL'} apps=${APPS.length} failedSteps=${failed}（预算口径：zip ≤13/16 MB，单文件 HTML ≤15/20 MB，详见 npm run budget）`);
if (failed > 0) process.exitCode = 1;