#!/usr/bin/env node
// 资产登记门禁（从 0.3.0 起对每个 apps/<slug> 强制执行；0 app 时骨架模式通过）。
// 校验：
//   1. apps/<slug>/assets.manifest.json 的字段、类型、id 唯一、文件存在、字节数一致
//   2. 资产来源字段：comfyui 必须有 workflow 与 model，且 model（可写多个，用 " + " 分隔）必须全部在
//      docs/data/model-licenses.csv 的 approved 清单里（模型许可门禁）；blender 必须有 model（源 .blend 名）；license 不能是占位词
//   3. 有资产的 app 必须有 assets-src/<slug>/art-bible.md（且非空）
//   4. docs/assets-ledger.csv（若存在）表头与每行字段数、license 列
// 输入为空（0 个 app）时按骨架模式通过。

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadModelPolicy } from '../tools/comfy/model_policy.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let modelPolicy;
try {
  modelPolicy = loadModelPolicy(join(root, 'docs', 'data', 'model-licenses.csv'));
} catch (err) {
  console.error(`[assets-check] FAIL model policy unreadable: ${err.message}`);
  process.exit(1);
}

const ALLOWED_TYPES = new Set(['model', 'texture', 'sky', 'icon', 'splash', 'audio', 'bgm', 'sfx', 'font', 'ui', 'other']);
const ALLOWED_TOOLS = new Set(['blender', 'comfyui', 'local-llm', 'web-audio', 'procedural', 'code', 'other']);
const PLACEHOLDER_LICENSES = new Set(['unknown', 'pending', 'tbd', 'todo', 'none', 'n/a', 'na', '-', '?']);
const REQUIRED_FIELDS = ['id', 'type', 'file', 'bytes', 'sourceTool', 'toolVersion', 'license', 'createdAt'];
const LEDGER_HEADER = 'app,id,type,file,bytes,sourceTool,toolVersion,model,workflow,prompt,seed,license,createdAt,note';

const errors = [];
const notes = [];
let appCount = 0;
let entryCount = 0;

function isPlaceholderLicense(value) {
  if (typeof value !== 'string') return true;
  const v = value.trim().toLowerCase();
  return v.length === 0 || PLACEHOLDER_LICENSES.has(v);
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function safeAppDirs() {
  const appsDir = join(root, 'apps');
  if (!existsSync(appsDir)) return [];
  return readdirSync(appsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
}

function checkManifest(slug) {
  const appDir = join(root, 'apps', slug);
  const manifestPath = join(appDir, 'assets.manifest.json');
  if (!existsSync(manifestPath)) {
    errors.push(`apps/${slug}: missing assets.manifest.json`);
    return;
  }
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch (err) {
    errors.push(`apps/${slug}/assets.manifest.json: invalid JSON (${err.message})`);
    return;
  }
  if (typeof manifest !== 'object' || manifest === null || Array.isArray(manifest)) {
    errors.push(`apps/${slug}/assets.manifest.json: top-level must be an object { app, entries }`);
    return;
  }
  if (manifest.app !== slug) {
    errors.push(`apps/${slug}/assets.manifest.json: app field must equal "${slug}" (got ${JSON.stringify(manifest.app)})`);
  }
  if (!Array.isArray(manifest.entries)) {
    errors.push(`apps/${slug}/assets.manifest.json: entries must be an array`);
    return;
  }
  const seen = new Set();
  for (const [index, entry] of manifest.entries.entries()) {
    const label = `apps/${slug}/assets.manifest.json entries[${index}]`;
    if (typeof entry !== 'object' || entry === null) {
      errors.push(`${label}: must be an object`);
      continue;
    }
    entryCount += 1;
    for (const field of REQUIRED_FIELDS) {
      if (entry[field] === undefined || entry[field] === null || entry[field] === '') {
        errors.push(`${label}: missing required field "${field}"`);
      }
    }
    if (isNonEmptyString(entry.id)) {
      if (seen.has(entry.id)) errors.push(`${label}: duplicate id "${entry.id}"`);
      seen.add(entry.id);
    } else {
      errors.push(`${label}: id must be a non-empty string`);
    }
    if (!ALLOWED_TYPES.has(entry.type)) errors.push(`${label} (${entry.id}): type "${entry.type}" not in ${[...ALLOWED_TYPES].join('|')}`);
    if (!ALLOWED_TOOLS.has(entry.sourceTool)) errors.push(`${label} (${entry.id}): sourceTool "${entry.sourceTool}" not in ${[...ALLOWED_TOOLS].join('|')}`);
    if (isPlaceholderLicense(entry.license)) errors.push(`${label} (${entry.id}): license is missing or a placeholder`);
    if (!isNonEmptyString(entry.toolVersion)) errors.push(`${label} (${entry.id}): toolVersion must be a non-empty string`);
    if (!isNonEmptyString(entry.createdAt)) errors.push(`${label} (${entry.id}): createdAt must be a non-empty string`);

    if (entry.sourceTool === 'comfyui') {
      if (!isNonEmptyString(entry.workflow)) {
        errors.push(`${label} (${entry.id}): comfyui entries must record "workflow"`);
      }
      if (!isNonEmptyString(entry.model)) {
        errors.push(`${label} (${entry.id}): comfyui entries must record "model" (approved ComfyUI model filename)`);
      } else {
        const models = entry.model.split('+').map((m) => m.trim()).filter(Boolean);
        if (models.length === 0) errors.push(`${label} (${entry.id}): comfyui "model" lists no model file`);
        for (const model of models) {
          if (!modelPolicy.approved.has(model)) {
            errors.push(`${label} (${entry.id}): comfyui model "${model}" is not approved in docs/data/model-licenses.csv`);
          }
        }
      }
    }
    if (entry.sourceTool === 'blender' && !isNonEmptyString(entry.model)) {
      errors.push(`${label} (${entry.id}): blender entries must record "model" (source .blend file name)`);
    }

    if (isNonEmptyString(entry.file)) {
      if (entry.file.startsWith('/') || entry.file.startsWith('\\') || entry.file.split(/[\\/]/).includes('..')) {
        errors.push(`${label} (${entry.id}): file must be a relative path inside the app without "..": ${entry.file}`);
      } else {
        const abs = resolve(appDir, entry.file);
        const rel = relative(appDir, abs);
        if (rel.startsWith('..') || rel.includes(`..${sep}`)) {
          errors.push(`${label} (${entry.id}): file escapes app directory: ${entry.file}`);
        } else if (!existsSync(abs)) {
          errors.push(`${label} (${entry.id}): file not found: ${entry.file}`);
        } else {
          const size = statSync(abs).size;
          if (entry.bytes !== size) errors.push(`${label} (${entry.id}): bytes=${entry.bytes} but actual file size is ${size}`);
        }
      }
    }
  }
  if (manifest.entries.length > 0) {
    const artBible = join(root, 'assets-src', slug, 'art-bible.md');
    if (!existsSync(artBible) || readFileSync(artBible, 'utf8').trim().length === 0) {
      errors.push(`assets-src/${slug}/art-bible.md: required and non-empty once the app ships assets`);
    }
  } else {
    notes.push(`apps/${slug}: manifest has 0 entries`);
  }
}

function checkLedger() {
  const ledgerPath = join(root, 'docs', 'assets-ledger.csv');
  if (!existsSync(ledgerPath)) {
    if (entryCount > 0) errors.push('docs/assets-ledger.csv: missing while apps ship assets');
    return 0;
  }
  const lines = readFileSync(ledgerPath, 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  if (lines.length === 0 || lines[0] !== LEDGER_HEADER) {
    errors.push(`docs/assets-ledger.csv: header must be "${LEDGER_HEADER}"`);
    return 0;
  }
  const header = LEDGER_HEADER.split(',');
  const licenseIndex = header.indexOf('license');
  let rows = 0;
  for (let i = 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim() === '') continue;
    rows += 1;
    const cols = line.split(',');
    if (cols.length !== header.length) {
      errors.push(`docs/assets-ledger.csv line ${i + 1}: ${cols.length} columns, expected ${header.length}`);
      continue;
    }
    if (isPlaceholderLicense(cols[licenseIndex])) {
      errors.push(`docs/assets-ledger.csv line ${i + 1}: license is empty or a placeholder`);
    }
  }
  return rows;
}

for (const slug of safeAppDirs()) {
  appCount += 1;
  checkManifest(slug);
}
const ledgerRows = checkLedger();

if (errors.length > 0) {
  for (const e of errors) console.error('[assets-check] FAIL ' + e);
  console.error(`[assets-check] ${errors.length} error(s); apps=${appCount} entries=${entryCount} ledgerRows=${ledgerRows}`);
  process.exit(1);
}
for (const n of notes) console.log('[assets-check] note ' + n);
console.log(
  `[assets-check] OK ${appCount === 0 ? '(skeleton mode, 0 apps with manifests) ' : ''}apps=${appCount} entries=${entryCount} ledgerRows=${ledgerRows}`,
);