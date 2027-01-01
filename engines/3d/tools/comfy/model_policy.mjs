// 本地生成模型许可策略（零依赖，Node ESM）。
// 单一数据源：docs/data/model-licenses.csv；只有 decision=approved 且许可为宽松商用许可、输出无额外限制的模型才允许进入生产 workflow。
// workflow 里任何字符串输入值只要是模型文件扩展名（.safetensors/.ckpt/.pt/.pth/.bin/.gguf），都必须出现在 approved 列表里；否则默认拒绝（default deny）。

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(HERE, '..', '..');
export const MODEL_POLICY_CSV = join(REPO_ROOT, 'docs', 'data', 'model-licenses.csv');

export const MODEL_POLICY_HEADER = 'file,role,model,license,commercial_use,output_terms,source_url,verified_on,decision,note';

/** 只有这些许可才视为「可免费商用、对输出无限制」的宽松许可；OpenRAIL / Research / Non-Commercial 一律不在内 */
export const APPROVED_MODEL_LICENSES = new Set([
  'Apache-2.0',
  'MIT',
  'MIT-0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  '0BSD',
  'ISC',
  'CC0-1.0',
  'Unlicense',
]);

export const MODEL_FILE_EXTENSIONS = ['.safetensors', '.ckpt', '.pt', '.pth', '.bin', '.gguf'];

/** 解析一行 CSV（支持双引号包裹与 "" 转义） */
export function parseCsvLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

/** 读取许可 CSV，返回 { header, rows, byFile, approved } */
export function loadModelPolicy(csvPath = MODEL_POLICY_CSV) {
  let text;
  try {
    text = readFileSync(csvPath, 'utf8').replace(/^\uFEFF/, '');
  } catch (err) {
    throw new Error(`model policy CSV unreadable: ${csvPath} (${err.message})`);
  }
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) throw new Error('model policy CSV is empty');
  const header = lines[0];
  if (header !== MODEL_POLICY_HEADER) {
    throw new Error(`model policy CSV header mismatch: expected "${MODEL_POLICY_HEADER}" got "${header}"`);
  }
  const columns = header.split(',');
  const rows = [];
  const byFile = new Map();
  const duplicates = [];
  for (let i = 1; i < lines.length; i += 1) {
    const fields = parseCsvLine(lines[i]);
    if (fields.length !== columns.length) {
      throw new Error(`model policy CSV line ${i + 1}: ${fields.length} columns, expected ${columns.length}`);
    }
    const row = {};
    columns.forEach((name, idx) => {
      row[name] = fields[idx].trim();
    });
    row.line = i + 1;
    if (byFile.has(row.file)) duplicates.push(row.file);
    byFile.set(row.file, row);
    rows.push(row);
  }
  const approved = new Set(rows.filter(isRowApproved).map((row) => row.file));
  return { header, rows, byFile, approved, duplicates };
}

/** 单个 CSV 行是否满足「可免费商用 + 输出无限制 + 有官方来源」 */
export function isRowApproved(row) {
  return (
    row.decision === 'approved' &&
    APPROVED_MODEL_LICENSES.has(row.license) &&
    row.commercial_use === 'allowed' &&
    row.output_terms === 'no-restrictions' &&
    /^https:\/\/\S+/.test(row.source_url) &&
    /^\d{4}-\d{2}-\d{2}$/.test(row.verified_on)
  );
}

/** 收集 CSV 行的问题（compliance 与测试共用） */
export function validateModelPolicyRows(rows) {
  const problems = [];
  for (const row of rows) {
    const where = `docs/data/model-licenses.csv line ${row.line} (${row.file || '?'})`;
    if (!row.file) problems.push(`${where}: empty file`);
    if (!row.role) problems.push(`${where}: empty role`);
    if (!row.model) problems.push(`${where}: empty model`);
    if (!['approved', 'rejected'].includes(row.decision)) problems.push(`${where}: decision must be approved|rejected`);
    if (!['allowed', 'not-allowed', 'unknown'].includes(row.commercial_use)) problems.push(`${where}: invalid commercial_use`);
    if (!['no-restrictions', 'non-commercial-research-only', 'non-commercial-model', 'unknown'].includes(row.output_terms)) {
      problems.push(`${where}: invalid output_terms`);
    }
    if (row.decision === 'approved' && !isRowApproved(row)) {
      problems.push(`${where}: approved rows must use a permissive license + commercial_use=allowed + output_terms=no-restrictions + https source_url + verified_on`);
    }
    if (row.decision === 'rejected' && row.commercial_use === 'allowed' && APP_SAFE_OUTPUTS.has(row.output_terms)) {
      problems.push(`${where}: rejected row claims commercial_use=allowed + ${row.output_terms}; move it to approved or fix the data`);
    }
    if (!row.verified_on) problems.push(`${where}: missing verified_on`);
  }
  return problems;
}
const APP_SAFE_OUTPUTS = new Set(['no-restrictions']);

function isModelFileName(value) {
  const lower = value.toLowerCase();
  return MODEL_FILE_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/** 扫 workflow 中所有节点 inputs 里的模型文件名（不依赖 class_type 白名单，防止新加载器漏网） */
export function extractWorkflowModels(workflow) {
  const found = [];
  if (typeof workflow !== 'object' || workflow === null) return found;
  for (const [nodeId, node] of Object.entries(workflow)) {
    if (typeof node !== 'object' || node === null) continue;
    const inputs = node.inputs;
    if (typeof inputs !== 'object' || inputs === null) continue;
    for (const [inputKey, value] of Object.entries(inputs)) {
      if (typeof value !== 'string') continue;
      if (!isModelFileName(value)) continue;
      found.push({ nodeId, classType: node.class_type ?? '?', inputKey, file: value });
    }
  }
  return found;
}

/** 校验一个 workflow 引用的所有模型都在 approved 清单里 */
export function checkWorkflowModels(workflow, policy = loadModelPolicy()) {
  const references = extractWorkflowModels(workflow);
  const unapproved = [];
  for (const ref of references) {
    if (!policy.byFile.has(ref.file)) {
      unapproved.push({ ...ref, reason: 'not in docs/data/model-licenses.csv (default deny)' });
    } else if (!policy.approved.has(ref.file)) {
      const row = policy.byFile.get(ref.file);
      unapproved.push({ ...ref, reason: `decision=${row.decision} license=${row.license} commercial_use=${row.commercial_use}` });
    }
  }
  return { ok: unapproved.length === 0 && references.length > 0, references, unapproved };
}

/** 断言 workflow 可用；不通过时抛出带明细的错误，阻止提交到 ComfyUI */
export function assertWorkflowModelsApproved(workflow, policy = loadModelPolicy(), label = 'workflow') {
  const result = checkWorkflowModels(workflow, policy);
  if (result.references.length === 0) {
    throw new Error(`[model-policy] ${label}: no model file reference found in workflow; refusing unverifiable workflow`);
  }
  if (result.unapproved.length > 0) {
    const lines = result.unapproved.map((u) => `node ${u.nodeId} ${u.classType}.${u.inputKey} = ${u.file} (${u.reason})`);
    throw new Error(`[model-policy] ${label}: unapproved model(s), refusing to submit:\n- ${lines.join('\n- ')}`);
  }
  return result.references;
}