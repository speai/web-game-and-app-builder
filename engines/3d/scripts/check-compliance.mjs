#!/usr/bin/env node
// 合规门禁：把「核心边界 + 依赖许可 + 资产许可 + 本地生成模型许可」变成每次都能重跑的可执行检查。
// 检查项：
//   A. 仓库必有文件（LICENSE / THIRD_PARTY_NOTICES / CONTRIBUTING / CHANGELOG）与旗舰目录完整性（20 行）
//   B. 直接依赖白名单：runtime 仅 three；dev 仅 @types/three / typescript / vite / vitest；NOTICES 写明名称与版本
//   C. node_modules 内全部包的 license 必须在允许清单里（缺 license 直接失败）
//   D. 只有 @games3d/render 可以 import three；core / math3d / kernel-* 禁止 DOM、时钟、随机、存储、网络、Math 三角函数
//   E. 资产登记 license 不能为空/占位；ledger（若存在）逐行检查
//   F. 本地生成模型许可（默认拒绝）：docs/data/model-licenses.csv 里 approved 行必须是宽松商用许可 + 输出无限制；
//      所有 workflow（tools/comfy/workflows 与 assets-src/*/comfy/workflows）引用的模型文件必须全部 approved
// 不检查：apps 的 HTML / manifest（属于 0.2.0 起的 app-feel 审计）。

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  checkWorkflowModels,
  loadModelPolicy,
  validateModelPolicyRows,
} from '../tools/comfy/model_policy.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const violations = [];
let checkedFiles = 0;

const fail = (where, msg) => violations.push(`${where}: ${msg}`);

function rel(abs) {
  return relative(root, abs).replace(/\\/g, '/');
}

function readText(abs) {
  return readFileSync(abs, 'utf8');
}

function walkFiles(dir, predicate, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(abs, predicate, out);
    else if (entry.isFile() && predicate(abs, entry.name)) out.push(abs);
  }
  return out;
}

function stripComments(code) {
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
}

// ---------- A. 必有文件 + 旗舰目录 ----------
for (const required of ['LICENSE', 'THIRD_PARTY_NOTICES.md', 'CONTRIBUTING.md', 'CHANGELOG.md', 'README.md', 'docs/data/3d-games-catalog.csv']) {
  if (!existsSync(join(root, required))) fail('repo', `missing required file ${required}`);
}
try {
  const csv = readText(join(root, 'docs', 'data', '3d-games-catalog.csv')).replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  const header = 'id,cat,nameCn,nameEn,play,modes,hook,kernel,wave,form,camera,art,note';
  if (csv[0] !== header) fail('docs/data/3d-games-catalog.csv', 'unexpected header');
  const rows = csv.slice(1).filter((l) => l.trim().length > 0);
  if (rows.length !== 20) fail('docs/data/3d-games-catalog.csv', `expected 20 flagship rows, got ${rows.length}`);
  const ids = new Set();
  for (const [i, line] of rows.entries()) {
    const cols = line.split(',');
    if (cols.length !== 13) fail('docs/data/3d-games-catalog.csv', `row ${i + 2}: ${cols.length} columns`);
    if (cols[7] !== `kernel-${cols[0]}`) fail('docs/data/3d-games-catalog.csv', `row ${i + 2}: kernel must equal kernel-<id>`);
    if (ids.has(cols[0])) fail('docs/data/3d-games-catalog.csv', `duplicate id ${cols[0]}`);
    ids.add(cols[0]);
  }
} catch (err) {
  fail('docs/data/3d-games-catalog.csv', `unreadable (${err.message})`);
}

// ---------- B. 直接依赖白名单 ----------
const RUNTIME_DEPS = ['three'];
const DEV_DEPS = ['@types/three', 'typescript', 'vite', 'vitest'];
const pkg = JSON.parse(readText(join(root, 'package.json')));
const runtimeDeps = Object.keys(pkg.dependencies ?? {});
const devDeps = Object.keys(pkg.devDependencies ?? {});
for (const d of runtimeDeps) if (!RUNTIME_DEPS.includes(d)) fail('package.json', `runtime dependency outside allowlist: ${d}`);
for (const d of devDeps) if (!DEV_DEPS.includes(d)) fail('package.json', `devDependency outside allowlist: ${d}`);
for (const d of RUNTIME_DEPS) if (!runtimeDeps.includes(d)) fail('package.json', `missing runtime dependency: ${d}`);
const notices = existsSync(join(root, 'THIRD_PARTY_NOTICES.md')) ? readText(join(root, 'THIRD_PARTY_NOTICES.md')) : '';
for (const [name, version] of [...Object.entries(pkg.dependencies ?? {}), ...Object.entries(pkg.devDependencies ?? {})]) {
  if (!notices.includes(name) || !notices.includes(version)) {
    fail('THIRD_PARTY_NOTICES.md', `does not mention ${name}@${version}`);
  }
}

// ---------- C. node_modules 全部包 license ----------
const ALLOWED_LICENSES = new Set([
  'MIT',
  'MIT-0',
  'ISC',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  '0BSD',
  'BlueOak-1.0.0',
  'CC0-1.0',
  'Unlicense',
  'Python-2.0',
]);
function makeStats() {
  return { count: 0, licenses: new Map() };
}
const rootStats = makeStats();
function collectInstalled(nodeModulesDir, stats) {
  if (!existsSync(nodeModulesDir)) return;
  for (const entry of readdirSync(nodeModulesDir, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const abs = join(nodeModulesDir, entry.name);
    if (entry.name.startsWith('@')) {
      for (const sub of readdirSync(abs, { withFileTypes: true })) {
        if (!sub.isDirectory()) continue;
        inspectPackage(join(abs, sub.name), stats);
      }
    } else {
      inspectPackage(abs, stats);
    }
  }
}
function inspectPackage(pkgDir, stats) {
  const pj = join(pkgDir, 'package.json');
  if (!existsSync(pj)) return;
  stats.count += 1;
  let meta;
  try {
    meta = JSON.parse(readText(pj));
  } catch (err) {
    fail(rel(pj), `invalid package.json (${err.message})`);
    return;
  }
  const license = typeof meta.license === 'string' ? meta.license : meta.license?.type;
  if (!license) {
    fail(rel(pj), `missing license field for ${meta.name ?? '(unnamed)'}`);
  } else {
    stats.licenses.set(license, (stats.licenses.get(license) ?? 0) + 1);
    if (!ALLOWED_LICENSES.has(license)) fail(rel(pj), `license "${license}" not in allowlist (${meta.name})`);
  }
  const nested = join(pkgDir, 'node_modules');
  if (existsSync(nested)) collectInstalled(nested, stats);
}
if (!existsSync(join(root, 'node_modules'))) fail('node_modules', 'not installed (run npm install / npm ci)');
else collectInstalled(join(root, 'node_modules'), rootStats);
const installedCount = rootStats.count;
const licenseCounts = rootStats.licenses;
const formatLicenses = (map) => [...map.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(', ');

// ---------- C2. 原生壳独立子工程（platforms/*）：有 node_modules 才扫，但直接依赖必须在 NOTICES 写明名称与版本 ----------
const shellStats = [];
const platformsDir = join(root, 'platforms');
if (existsSync(platformsDir)) {
  for (const entry of readdirSync(platformsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const platformPkgPath = join(platformsDir, entry.name, 'package.json');
    if (!existsSync(platformPkgPath)) continue;
    let platformPkg;
    try {
      platformPkg = JSON.parse(readText(platformPkgPath));
    } catch (err) {
      fail(rel(platformPkgPath), `invalid package.json (${err.message})`);
      continue;
    }
    for (const [name, version] of [...Object.entries(platformPkg.dependencies ?? {}), ...Object.entries(platformPkg.devDependencies ?? {})]) {
      if (!notices.includes(name) || !notices.includes(version)) {
        fail('THIRD_PARTY_NOTICES.md', `does not mention ${name}@${version} (${rel(platformPkgPath)})`);
      }
    }
    const nm = join(platformsDir, entry.name, 'node_modules');
    if (!existsSync(nm)) continue;
    const stats = makeStats();
    collectInstalled(nm, stats);
    shellStats.push({ name: entry.name, stats });
  }
}

// ---------- D. 源码边界 ----------
const packagesDir = join(root, 'packages');
const packageDirs = existsSync(packagesDir)
  ? readdirSync(packagesDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && existsSync(join(packagesDir, d.name, 'package.json')))
      .map((d) => ({ dir: join(packagesDir, d.name), name: JSON.parse(readText(join(packagesDir, d.name, 'package.json'))).name }))
  : [];

const THREE_IMPORT = /(?:from\s*['"]three(?:\/[^'"]*)?['"]|import\s*\(\s*['"]three(?:\/[^'"]*)?['"]\s*\)|require\(\s*['"]three(?:\/[^'"]*)?['"]\s*\))/;
const ZERO_DEP_RULES = [
  [/\bMath\.random\b/, 'Math.random is forbidden in deterministic packages (use seeded rng)'],
  [/\bDate\.now\b/, 'Date.now is forbidden (inject now())'],
  [/\bnew\s+Date\b/, 'new Date is forbidden (inject now())'],
  [/\bperformance\.now\b/, 'performance.now is forbidden'],
  [/\b(?:localStorage|sessionStorage|indexedDB)\b/, 'direct storage access is forbidden (inject KeyValueStorage)'],
  [/\bdocument\./, 'DOM access (document.) is forbidden'],
  [/\bwindow\./, 'DOM access (window.) is forbidden'],
  [/\bnavigator\./, 'navigator access is forbidden'],
  [/\b(?:fetch|setTimeout|setInterval|requestAnimationFrame)\s*\(/, 'timers/network calls are forbidden'],
  [/\bMath\.(?:sin|cos|tan|atan2|atan|asin|acos)\b/, 'Math trig is forbidden (use @games3d/math3d dSin/dCos/dAtan2)'],
  [/https?:\/\//, 'remote URL literal is forbidden'],
];

for (const { dir, name } of packageDirs) {
  const srcDir = join(dir, 'src');
  const files = walkFiles(srcDir, (_abs, n) => /\.(?:ts|mts|js|mjs)$/.test(n));
  for (const abs of files) {
    checkedFiles += 1;
    const raw = readText(abs);
    const code = stripComments(raw);
    const isRender = name === '@games3d/render';
    const isZeroDep = name === '@games3d/core' || name === '@games3d/math3d' || name === '@games3d/physics3d' || name === '@games3d/level' || name.startsWith('@games3d/kernel-');
    if (!isRender && !name.startsWith('@games3d/render') && THREE_IMPORT.test(code)) {
      fail(rel(abs), `package ${name} must not import three (only @games3d/render may)`);
    }
    if (isZeroDep) {
      for (const [pattern, message] of ZERO_DEP_RULES) {
        if (pattern.test(code)) fail(rel(abs), message);
      }
    }
  }
}

// ---------- E. 资产许可 ----------
const PLACEHOLDER = new Set(['unknown', 'pending', 'tbd', 'todo', 'none', 'n/a', 'na', '-', '?']);
const appsDir = join(root, 'apps');
if (existsSync(appsDir)) {
  for (const entry of readdirSync(appsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const manifestPath = join(appsDir, entry.name, 'assets.manifest.json');
    if (!existsSync(manifestPath)) continue;
    try {
      const manifest = JSON.parse(readText(manifestPath));
      for (const item of manifest.entries ?? []) {
        const lic = String(item.license ?? '').trim().toLowerCase();
        if (!lic || PLACEHOLDER.has(lic)) fail(rel(manifestPath), `asset ${item.id} has missing/placeholder license`);
      }
    } catch (err) {
      fail(rel(manifestPath), `invalid JSON (${err.message})`);
    }
  }
}
const ledgerPath = join(root, 'docs', 'assets-ledger.csv');
if (existsSync(ledgerPath)) {
  const lines = readText(ledgerPath).replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  const header = lines[0].split(',');
  const licIdx = header.indexOf('license');
  if (licIdx < 0) fail('docs/assets-ledger.csv', 'missing license column');
  else {
    for (let i = 1; i < lines.length; i += 1) {
      const cols = lines[i].split(',');
      if (lines[i].trim() === '') continue;
      if (cols.length !== header.length) fail('docs/assets-ledger.csv', `line ${i + 1}: ${cols.length} columns, expected ${header.length}`);
      else if (PLACEHOLDER.has((cols[licIdx] ?? '').trim().toLowerCase())) fail('docs/assets-ledger.csv', `line ${i + 1}: missing/placeholder license`);
    }
  }
}

// ---------- F. 本地生成模型许可（默认拒绝） ----------
const MODEL_POLICY_PATH = join(root, 'docs', 'data', 'model-licenses.csv');
const approvedWorkflowModels = new Set();
let scannedWorkflows = 0;
if (!existsSync(MODEL_POLICY_PATH)) {
  fail('docs/data/model-licenses.csv', 'missing model license policy');
} else {
  try {
    const policy = loadModelPolicy(MODEL_POLICY_PATH);
    for (const problem of validateModelPolicyRows(policy.rows)) fail('docs/data/model-licenses.csv', problem);
    for (const dup of policy.duplicates) fail('docs/data/model-licenses.csv', `duplicate file row: ${dup}`);
    for (const file of policy.approved) approvedWorkflowModels.add(file);

    const workflowDirs = [join(root, 'tools', 'comfy', 'workflows')];
    const assetsSrcDir = join(root, 'assets-src');
    if (existsSync(assetsSrcDir)) {
      for (const entry of readdirSync(assetsSrcDir, { withFileTypes: true })) {
        if (entry.isDirectory()) workflowDirs.push(join(assetsSrcDir, entry.name, 'comfy', 'workflows'));
      }
    }
    for (const dir of workflowDirs) {
      for (const file of walkFiles(dir, (_abs, name) => name.endsWith('.json'))) {
        scannedWorkflows += 1;
        let workflow;
        try {
          const raw = JSON.parse(readText(file));
          workflow = {};
          for (const [id, node] of Object.entries(raw)) if (!id.startsWith('_')) workflow[id] = node;
        } catch (err) {
          fail(rel(file), `invalid workflow JSON (${err.message})`);
          continue;
        }
        const result = checkWorkflowModels(workflow, policy);
        if (result.references.length === 0) {
          fail(rel(file), 'workflow references no model file; cannot verify model license (default deny)');
        }
        for (const bad of result.unapproved) {
          fail(rel(file), `unapproved model ${bad.file} at node ${bad.nodeId} ${bad.classType}.${bad.inputKey} (${bad.reason})`);
        }
        for (const ref of result.references) {
          if (policy.approved.has(ref.file)) approvedWorkflowModels.add(ref.file);
        }
      }
    }
  } catch (err) {
    fail('docs/data/model-licenses.csv', `unreadable (${err.message})`);
  }
}

// ---------- 输出 ----------
if (violations.length > 0) {
  for (const v of violations) console.error('[compliance] FAIL ' + v);
  console.error(`[compliance] ${violations.length} violation(s); packages=${packageDirs.length} srcFiles=${checkedFiles} installedPackages=${installedCount}`);
  process.exit(1);
}
const shellSummary = shellStats.map(({ name, stats }) => `${name}{packages:${stats.count},licenses:[${formatLicenses(stats.licenses)}]}`).join(' ');
console.log(
  `[compliance] OK packages=${packageDirs.length} srcFiles=${checkedFiles} installedPackages=${installedCount} licenses=[${formatLicenses(licenseCounts)}] catalogRows=20 modelPolicyApproved=${approvedWorkflowModels.size} workflows=${scannedWorkflows} shellPlatforms=[${shellSummary}]`,
);