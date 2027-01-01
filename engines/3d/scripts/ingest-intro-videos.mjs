#!/usr/bin/env node
/**
 * 3D 引擎 · 过场视频入库签发（1.2.0-β/rc）
 *
 * 前置：对应槽位/档位的视频已生成且 video-qc.mjs 全绿（报告自动按 tier/slot 定位）。
 * 本脚本按「单一事实来源」写三处：
 *   1) 按槽位/档位复制 D:/ComfyUI/output/g3d-video/<brief>-<tier>.mp4 →
 *      intro:      apps/<app>/public/assets/video/intro.mp4        （fast）
 *                  apps/<app>/public/assets/video/intro-master.mp4 （master）
 *      outro:      apps/<app>/public/assets/video/outro.mp4
 *      transition: apps/<app>/public/assets/video/transition.mp4
 *   2) 更新 assets-src/video/briefs.json 的 measured / status / next；
 *   3) 在 docs/assets-ledger.csv 幂等替换 type=video 的对应 id 行（原始许可 Apache-2.0，对外由 Asset Forge 签发 CC BY 4.0）。
 *
 * 用法：node scripts/ingest-intro-videos.mjs [--tier fast|master] [--slot intro|outro|transition]
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BRIEFS = path.join(REPO, 'assets-src', 'video', 'briefs.json');
const JOBS = path.join(REPO, 'assets-src', 'video', 'jobs');
const LEDGER = path.join(REPO, 'docs', 'assets-ledger.csv');
const args = process.argv.slice(2);
const argVal = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const TIER = argVal('--tier') ?? 'fast';
const SLOT = argVal('--slot') ?? 'intro';
const SLOT_META = {
  intro: {
    briefSlot: 'video:intro',
    ledgerId: (tier) => (tier === 'master' ? 'intro-master' : 'intro'),
    targetName: (tier) => (tier === 'master' ? 'intro-master.mp4' : 'intro.mp4'),
    label: '片头视频',
  },
  outro: {
    briefSlot: 'video:outro',
    ledgerId: () => 'outro',
    targetName: () => 'outro.mp4',
    label: '片尾视频（结算致谢）',
  },
  transition: {
    briefSlot: 'video:transition',
    ledgerId: () => 'transition',
    targetName: () => 'transition.mp4',
    label: '开局转场视频',
  },
};
if (!SLOT_META[SLOT]) throw new Error(`--slot 必须是 intro / outro / transition（收到 ${SLOT}）`);
if (!['fast', 'master'].includes(TIER)) throw new Error(`--tier 必须是 fast / master（收到 ${TIER}）`);
const META = SLOT_META[SLOT];

const HEADER = ['app', 'id', 'type', 'file', 'bytes', 'sourceTool', 'toolVersion', 'model', 'workflow', 'prompt', 'seed', 'license', 'createdAt', 'note'];
const SAFE_SEG = /^[A-Za-z0-9._-]+$/;

const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const csvCell = (v) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** 与仓库既有账本一致的 CSV 解析（支持引号字段） */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (c !== '\r') cell += c;
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

const qcSuffix = TIER === 'fast' && SLOT === 'intro' ? '' : TIER === 'fast' ? `-${SLOT}` : `-${TIER}`;
const QC_REPORT_REL = `docs/probes/2026-12-31-video-qc${qcSuffix}-report.json`;
const QC_REPORT = path.join(REPO, QC_REPORT_REL);
const doc = JSON.parse(fs.readFileSync(BRIEFS, 'utf8'));
if (!fs.existsSync(QC_REPORT)) {
  console.error(`[ingest] 缺少 QC 报告 ${QC_REPORT_REL}：先运行 node scripts/video-qc.mjs --slot ${SLOT} --tier ${TIER}`);
  process.exit(1);
}
const qc = JSON.parse(fs.readFileSync(QC_REPORT, 'utf8'));
if (qc.summary?.allOk !== true) {
  console.error(`[ingest] ${QC_REPORT_REL} 未全绿，拒绝入库`);
  process.exit(1);
}
const qcByApp = new Map((qc.items ?? []).filter((it) => it.tier === TIER && it.ok).map((it) => [it.app, it]));
const slotBriefs = doc.briefs.filter((b) => b.slot === META.briefSlot && b.tiers?.[TIER]);
if (slotBriefs.length === 0) {
  console.error(`[ingest] briefs.json 中没有 ${META.briefSlot} 的 ${TIER} 档 brief`);
  process.exit(1);
}

const ledgerRows = parseCsv(fs.readFileSync(LEDGER, 'utf8'));
const headerIdx = ledgerRows.findIndex((r) => r[0] === 'app' && r[1] === 'id');
if (headerIdx !== 0) throw new Error('账本表头异常');
const oldRows = ledgerRows.slice(1);
if (oldRows.some((r) => r.length !== HEADER.length)) throw new Error('账本存在列数异常的行');
const ledgerId = META.ledgerId(TIER);
const kept = oldRows.filter((r) => !(r[1] === ledgerId && r[2] === 'video'));

const newRows = [];
let failed = 0;
for (const brief of slotBriefs) {
  const tierCfg = brief.tiers[TIER];
  const jobFiles = fs.readdirSync(JOBS).filter((f) => f.startsWith(`${brief.id}-${TIER}-`) && f.endsWith('.json')).sort();
  const jobFile = jobFiles[jobFiles.length - 1];
  if (!jobFile || !tierCfg) {
    console.error(`  ✗ ${brief.app}: 缺 job 或档位规格`);
    failed++;
    continue;
  }
  const job = JSON.parse(fs.readFileSync(path.join(JOBS, jobFile), 'utf8'));
  const qcItem = qcByApp.get(brief.app);
  if (!qcItem) {
    console.error(`  ✗ ${brief.app}: QC 报告无通过记录`);
    failed++;
    continue;
  }
  if (!fs.existsSync(job.output)) {
    console.error(`  ✗ ${brief.app}: job.output 不在盘 ${job.output}`);
    failed++;
    continue;
  }
  const bytes = fs.statSync(job.output).size;
  const digest = sha256(job.output);
  if (bytes !== job.bytes || digest !== job.sha256) {
    console.error(`  ✗ ${brief.app}: 产物与 job 记录不一致（${bytes}/${job.bytes} B）`);
    failed++;
    continue;
  }
  if (!SAFE_SEG.test(brief.app)) throw new Error(`非法 app 名：${brief.app}`);
  const targetDir = path.join(REPO, 'apps', brief.app, 'public', 'assets', 'video');
  fs.mkdirSync(targetDir, { recursive: true });
  const targetName = META.targetName(TIER);
  const target = path.join(targetDir, targetName);
  fs.copyFileSync(job.output, target);
  const copiedSha = sha256(target);
  if (copiedSha !== digest) {
    console.error(`  ✗ ${brief.app}: 复制后 sha256 不一致`);
    failed++;
    continue;
  }
  const probe = qcItem.probe;
  const metrics = qcItem.metrics ?? {};
  const createdAt = String(job.createdAt ?? '').slice(0, 10) || '2026-12-31';
  const models = (job.models ?? brief.license.models).join(' + ');
  const tierLabel = SLOT === 'intro' ? (TIER === 'master' ? 'master 高清母版档' : 'fast 轻量档') : TIER === 'fast' ? '标准档' : `${TIER} 档`;
  const note = `${META.label} ${targetName}：${probe.width}×${probe.height} ${probe.frames}f@${Number((probe.frames / probe.durationSec).toFixed(3))}fps ${probe.durationSec}s ${bytes} B；首帧=横屏启动屏；Wan2.2 I2V-A14B nvfp4（Apache-2.0 零附加条件，对外 CC BY 4.0）；AI 客观质检 SSIM ${Number(metrics.ssimFirstFrame).toFixed(3)} / 0 冻帧 / 0 黑场，抽帧拼版 AI 目检通过（${qcItem.strip}）；${tierLabel}；job ${jobFile}；sha256 ${digest.slice(0, 16)}…`;
  newRows.push([
    brief.app,
    ledgerId,
    'video',
    `public/assets/video/${targetName}`,
    String(bytes),
    'comfyui',
    `ComfyUI ${job.comfyuiVersion ?? '0.50.0'}`,
    models,
    job.workflow ?? tierCfg.workflow,
    brief.prompt,
    String(job.seed ?? tierCfg.defaultSeed),
    'Apache-2.0',
    createdAt,
    note,
  ]);

  const measured = {
    bytes,
    sha256: digest,
    durationSec: probe.durationSec,
    width: probe.width,
    height: probe.height,
    frames: probe.frames,
    fps: Number((probe.frames / probe.durationSec).toFixed(3)),
    output: job.output,
    job: `assets-src/video/jobs/${jobFile}`,
    generatedAt: job.createdAt,
    wallMs: job.wallMs,
    tier: TIER,
    qc: {
      report: QC_REPORT_REL,
      strip: qcItem.strip,
      ssimFirstFrame: metrics.ssimFirstFrame,
      freezeCount: metrics.freezeCount,
      blackCount: metrics.blackCount,
    },
    note: `${probe.width}×${probe.height} · ${probe.frames}f@${tierCfg.fps}fps · ${probe.durationSec}s；首帧=横屏启动屏；AI 客观质检 SSIM ${Number(metrics.ssimFirstFrame).toFixed(3)} / 0 冻帧 / 0 黑场，抽帧拼版 AI 目检通过；${tierLabel}`,
  };
  brief.measured = { ...(brief.measured ?? {}), [TIER]: measured };
  brief.status = 'in-library';
  if (SLOT === 'intro') {
    const hasFast = Boolean(brief.measured.fast);
    const hasMaster = Boolean(brief.measured.master);
    brief.next = hasFast && hasMaster
      ? '1.2.0-rc：fast 轻量档 + master 高清母版档均已入 Studio 素材库（片头槽位）与 Asset Forge（CC BY 4.0），Studio 可在轻量/高清间切换'
      : '1.2.0-rc：片头 fast 轻量档已入 Studio 素材库；master 高清母版档待生成';
  } else {
    brief.next = `1.2.0-rc：${META.label}已入 Studio 素材库（${SLOT} 槽位）与 Asset Forge（CC BY 4.0）`;
  }
  console.log(`  ✓ ${brief.app.padEnd(13)} → apps/${brief.app}/public/assets/video/${targetName}（${bytes} B）`);
}

if (failed > 0) {
  console.error(`[ingest] ${failed} 条失败，未写账本与 briefs`);
  process.exit(1);
}

const allRows = [...kept, ...newRows];
const csv = [HEADER.join(','), ...allRows.map((r) => r.map(csvCell).join(','))].join('\n') + '\n';
fs.writeFileSync(LEDGER, csv, 'utf8');
fs.writeFileSync(BRIEFS, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
console.log(`[ingest] ${SLOT}/${TIER}：账本 ${oldRows.length} → ${allRows.length} 行（写入 ${newRows.length} 条 id=${ledgerId} 的 video）；briefs.json ${slotBriefs.length} 条 measured.${TIER} 已登记`);
