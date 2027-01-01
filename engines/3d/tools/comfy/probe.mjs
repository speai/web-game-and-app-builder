#!/usr/bin/env node
// ComfyUI 探活：GET /system_stats，输出精简 JSON。
// 用法：node tools/comfy/probe.mjs [--base-url http://127.0.0.1:8188] [--timeout-ms 5000]

import { ComfyClient, DEFAULT_BASE_URL } from './comfy_client.mjs';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--base-url') out.baseUrl = argv[++i];
    else if (a === '--timeout-ms') out.timeoutMs = Number(argv[++i]);
    else if (a === '--help' || a === '-h') out.help = true;
    else throw new Error(`unknown argument: ${a}`);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
if (args.help) {
  console.log('usage: node tools/comfy/probe.mjs [--base-url URL] [--timeout-ms MS]');
  process.exit(0);
}

const started = Date.now();
try {
  const client = new ComfyClient({ baseUrl: args.baseUrl ?? process.env.COMFYUI_BASE_URL ?? DEFAULT_BASE_URL });
  const stats = await client.systemStats(Number.isFinite(args.timeoutMs) ? args.timeoutMs : 5000);
  const system = stats.system ?? {};
  const devices = Array.isArray(stats.devices) ? stats.devices : [];
  const summary = {
    ok: true,
    baseUrl: client.baseUrl,
    elapsedMs: Date.now() - started,
    comfyuiVersion: system.comfyui_version ?? null,
    pythonVersion: system.python_version ?? null,
    pytorchVersion: system.pytorch_version ?? null,
    os: system.os ?? null,
    ramTotalBytes: system.ram_total ?? null,
    ramFreeBytes: system.ram_free ?? null,
    devices: devices.map((d) => ({
      index: d.index ?? null,
      name: d.name ?? null,
      type: d.type ?? null,
      vramTotalBytes: d.vram_total ?? null,
      vramFreeBytes: d.vram_free ?? null,
      torchVramTotalBytes: d.torch_vram_total ?? null,
    })),
  };
  console.log(JSON.stringify(summary, null, 2));
} catch (err) {
  console.log(JSON.stringify({ ok: false, baseUrl: args.baseUrl ?? DEFAULT_BASE_URL, elapsedMs: Date.now() - started, error: err?.message ?? String(err) }, null, 2));
  process.exit(1);
}