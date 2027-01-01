// ComfyUI HTTP API 客户端（零依赖，Node 22 全局 fetch）。
// 只用官方接口：GET /system_stats → POST /prompt → GET /history/{id} → GET /view。
// 用途：0.1.0 探活与单张探针出图；后续旗舰资产生产复用同一客户端。

import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const DEFAULT_BASE_URL = 'http://127.0.0.1:8188';

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function normalizeBaseUrl(baseUrl) {
  const trimmed = String(baseUrl ?? '').trim();
  if (!trimmed) throw new Error('baseUrl is empty');
  let url;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error(`invalid ComfyUI baseUrl: ${trimmed}`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error(`unsupported protocol: ${url.protocol}`);
  return trimmed.replace(/\/+$/, '');
}

/** 校验 API 格式 workflow：每个节点都有字符串 class_type 与 inputs 对象 */
export function validateWorkflow(workflow) {
  if (typeof workflow !== 'object' || workflow === null || Array.isArray(workflow)) {
    throw new Error('workflow must be a JSON object of nodes');
  }
  const ids = Object.keys(workflow);
  if (ids.length === 0) throw new Error('workflow has no nodes');
  const problems = [];
  for (const id of ids) {
    const node = workflow[id];
    if (typeof node !== 'object' || node === null) {
      problems.push(`${id}: not an object`);
      continue;
    }
    if (typeof node.class_type !== 'string' || !node.class_type) problems.push(`${id}: missing class_type`);
    if (typeof node.inputs !== 'object' || node.inputs === null || Array.isArray(node.inputs)) {
      problems.push(`${id}: missing inputs object`);
    }
  }
  if (problems.length > 0) throw new Error(`invalid workflow nodes: ${problems.join('; ')}`);
  return workflow;
}

/** 读取 API 格式 workflow JSON，剥离顶层 _ 开头的说明字段（如 _meta） */
export function loadWorkflowJson(filePath) {
  const raw = JSON.parse(readFileSync(filePath, 'utf8'));
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error(`workflow file is not a JSON object: ${filePath}`);
  }
  const workflow = {};
  for (const [id, node] of Object.entries(raw)) {
    if (id.startsWith('_')) continue;
    workflow[id] = node;
  }
  return validateWorkflow(workflow);
}

/** 深拷贝 workflow 并把 overrides（nodeId → inputs 补丁）合并进去 */
export function applyOverrides(workflow, overrides = {}) {
  const clone = JSON.parse(JSON.stringify(workflow));
  for (const [nodeId, patch] of Object.entries(overrides)) {
    const node = clone[nodeId];
    if (!node) throw new Error(`override references unknown node id: ${nodeId}`);
    if (typeof patch !== 'object' || patch === null || Array.isArray(patch)) {
      throw new Error(`override for node ${nodeId} must be an inputs object`);
    }
    node.inputs = node.inputs ?? {};
    Object.assign(node.inputs, patch);
  }
  return clone;
}

export class ComfyClient {
  constructor({ baseUrl = DEFAULT_BASE_URL, clientId = randomUUID() } = {}) {
    this.baseUrl = normalizeBaseUrl(baseUrl);
    this.clientId = clientId;
  }

  async systemStats(timeoutMs = 5000) {
    const res = await fetch(`${this.baseUrl}/system_stats`, { signal: AbortSignal.timeout(timeoutMs) });
    const text = await res.text();
    if (!res.ok) throw new Error(`GET /system_stats failed HTTP ${res.status}: ${text.slice(0, 200)}`);
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      throw new Error('GET /system_stats returned non-JSON body');
    }
    return body;
  }

  async submitPrompt(prompt, { timeoutMs = 30000 } = {}) {
    const res = await fetch(`${this.baseUrl}/prompt`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt, client_id: this.clientId }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      throw new Error(`POST /prompt returned non-JSON (HTTP ${res.status}): ${text.slice(0, 200)}`);
    }
    if (!res.ok) {
      const detail = body?.error ? JSON.stringify(body.error) : text.slice(0, 500);
      const nodeErrors = body?.node_errors ? ` node_errors=${JSON.stringify(body.node_errors).slice(0, 800)}` : '';
      throw new Error(`POST /prompt failed HTTP ${res.status}: ${detail}${nodeErrors}`);
    }
    if (typeof body?.prompt_id !== 'string' || !body.prompt_id) {
      throw new Error(`POST /prompt response missing prompt_id: ${text.slice(0, 300)}`);
    }
    return { promptId: body.prompt_id, number: body.number ?? null, nodeErrors: body.node_errors ?? null };
  }

  async getHistory(promptId, timeoutMs = 15000) {
    const res = await fetch(`${this.baseUrl}/history/${encodeURIComponent(promptId)}`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`GET /history/${promptId} failed HTTP ${res.status}`);
    return res.json();
  }

  /**
   * 轮询 /history 直到出现输出图片。
   * 返回 { images: [{ nodeId, filename, subfolder, type }], entry, elapsedMs, polls }
   */
  async waitForOutputs(promptId, { timeoutMs = 600000, pollIntervalMs = 1000, onPoll } = {}) {
    const started = Date.now();
    let polls = 0;
    let lastError = null;
    for (;;) {
      polls += 1;
      let history = null;
      try {
        // 共享队列繁忙时 /history 可能几秒到十几秒才响应，单次轮询给 25s
        history = await this.getHistory(promptId, 25000);
      } catch (err) {
        lastError = err;
      }
      const entry = history && typeof history === 'object' ? history[promptId] : undefined;
      if (entry) {
        const status = entry.status ?? {};
        if (status.status_str === 'error') {
          throw new Error(`ComfyUI execution error: ${JSON.stringify(status.messages ?? status).slice(0, 1200)}`);
        }
        const images = [];
        for (const [nodeId, out] of Object.entries(entry.outputs ?? {})) {
          for (const img of out?.images ?? []) {
            images.push({ nodeId, filename: img.filename, subfolder: img.subfolder ?? '', type: img.type ?? 'output' });
          }
        }
        if (images.length > 0) {
          return { images, entry, elapsedMs: Date.now() - started, polls };
        }
        if (status.completed === true || status.status_str === 'success') {
          return { images: [], entry, elapsedMs: Date.now() - started, polls };
        }
      }
      const elapsed = Date.now() - started;
      if (elapsed > timeoutMs) {
        throw new Error(
          `timed out waiting for prompt ${promptId} after ${timeoutMs}ms (polls=${polls})${lastError ? `; last poll error: ${lastError.message}` : ''}`,
        );
      }
      onPoll?.({ elapsedMs: elapsed, polls });
      await sleep(pollIntervalMs);
    }
  }

  async downloadImage(img, { timeoutMs = 60000 } = {}) {
    const qs = new URLSearchParams({
      filename: img.filename,
      subfolder: img.subfolder ?? '',
      type: img.type ?? 'output',
    });
    const res = await fetch(`${this.baseUrl}/view?${qs.toString()}`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`GET /view failed HTTP ${res.status} for ${img.filename}`);
    return Buffer.from(await res.arrayBuffer());
  }
}