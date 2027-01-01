#!/usr/bin/env node
/**
 * SpecForge · 2D 全面 AI 化 · L2 装饰底纹（texture）生产线（P3）
 *
 * 上游与 L0 相同：Z-Image-Turbo int8（Apache-2.0，已登记 model-licenses.csv），本地 ComfyUI 0.50.0。
 * 范围：按 docs/03-2D全面AI化方案.md L2 计划，除 grid（纯几何扁平，不加底纹）外 5 个品类共 89 个模板，
 * 每个模板生成 1 张 512×512 低对比无缝平铺装饰底纹（WebP q78，单件 ≤ 80 KB）。
 * 输出：library/2d/<slug>/texture.webp + library/2d/jobs/texture-<slug>.json + library/2d/ledger-textures.csv
 * 只做装饰层，不参与玩法判定；对外 CC BY 4.0（由 scripts/build-assetforge.mjs 统一签发）。
 *
 * 用法：
 *   node scripts/build-2d-textures.mjs [--only a,b] [--limit N] [--force]   生成缺失（或全部）底纹
 *   node scripts/build-2d-textures.mjs --ledger                              仅按现有 jobs 重写 ledger-textures.csv
 *   node scripts/build-2d-textures.mjs --check                               校验 jobs / 文件 / 预算 / 账本
 */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const LIB = join(ROOT, 'library', '2d');
const JOBS_DIR = join(LIB, 'jobs');
const LEDGER_PATH = join(LIB, 'ledger-textures.csv');
const WORKFLOW_REL = 'library/2d/workflows/z-image-2d.json';
const WORKFLOW_ABS = join(ROOT, WORKFLOW_REL);
const JOB_TOOL = join(ROOT, 'engines', '3d', 'tools', 'comfy', 'workflow-job.mjs');
const MODEL_STRING = 'z_image_turbo_int8_convrot.safetensors + qwen_3_4b.safetensors + ae.safetensors';
const UPSTREAM_LICENSE = 'Apache-2.0';
const CREATED_AT = '2026-12-31';
const SIZE = 512;
const BUDGET_BYTES = 80000;
/* L2 计划：grid（纯几何扁平）不需要底纹，其余 5 类按模板各 1 张 */
const L2_CATEGORIES = new Set(['merge', 'arcade', 'board', 'quiz', 'casual']);
const CATEGORY_LABEL = {
  merge: '数字合并',
  arcade: '街机动作',
  board: '棋牌桌面',
  quiz: '知识问答',
  casual: '休闲治愈',
};

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const opt = (name, fallback = '') => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : fallback;
};

const catalog = JSON.parse(readFileSync(join(ROOT, 'catalog', 'catalog.json'), 'utf8'));
const entries = catalog.entries.filter((e) => e.engine === '2d' && L2_CATEGORIES.has(e.category.id));

const STYLE_BY_CATEGORY = {
  merge: '极简扁平矢量底纹，奶油白、蜜桃粉、薄荷绿与淡蓝的马卡龙配色，规则重复的圆角小方块图案清晰可见，柔和渐变',
  arcade: '深色赛博霓虹底纹，暗蓝紫底色上青色与粉红光轨、细网格与速度线重复排布，色彩鲜明不抢主体',
  board: '温润木质纹理与玉石细纹叠加的典雅底纹，胡桃木与暖米色，细腻织物感，低对比度',
  quiz: '明亮纸感底纹，浅米色纸面上清晰的淡蓝横线、小星芒与彩色铅笔短线组成规则重复图案，色彩柔和清晰可辨',
  casual: '温暖治愈系手绘底纹，奶油底色上若隐若现的咖啡渍、花叶与小圆点，粉彩水彩晕染，细腻柔和',
};
const MOTIF_BY_CATEGORY = {
  merge: '大小不一的圆角方块以相同间距隐约平铺，半透明柔光，整体均匀无中心焦点',
  arcade: '细密等距网格上叠淡淡霓虹光斑与斜向光束，四边图案连续可无缝衔接，整体均匀',
  board: '细木纹与规则菱形暗纹平铺，玉石微光点缀，四边连续，整体均匀',
  quiz: '淡淡的横线纸纹、细小星芒与铅笔短线平铺，四边连续，整体均匀',
  casual: '小圆点、细枝叶与淡彩水渍重复平铺，四边连续，整体均匀',
};

const csvEscape = (v) => {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
const sha256Of = (buf) => createHash('sha256').update(buf).digest('hex');

function promptFor(entry) {
  const style = STYLE_BY_CATEGORY[entry.category.id] ?? '精致低对比装饰底纹，高级配色';
  const motif = MOTIF_BY_CATEGORY[entry.category.id] ?? '柔和渐变与几何暗纹平铺，四边连续';
  const strong = entry.category.id === 'merge' || entry.category.id === 'quiz';
  return (
    `正方形无缝平铺装饰底纹，用作游戏界面背景的底层暗纹：${style}。${motif}。` +
    `${strong ? '平铺单元大小均匀、重复节奏清晰可见，色彩明快但不过分抢眼' : '低对比度、柔和均匀'}、纹理细腻、四边可连续平铺、没有明显中心主体或具象人物。` +
    `纯装饰底纹；绝对不出现任何文字、汉字、字母、数字、符号、标志、棋盘格、屏幕、手机、电子设备、界面、按钮或水印。`
  );
}

function loadJobs() {
  const jobs = new Map();
  if (!existsSync(JOBS_DIR)) return jobs;
  for (const f of readdirSync(JOBS_DIR)) {
    if (!f.startsWith('texture-') || !f.endsWith('.json')) continue;
    try {
      const j = JSON.parse(readFileSync(join(JOBS_DIR, f), 'utf8'));
      if (j && j.slug && j.assetId === 'texture') jobs.set(j.slug, j);
    } catch {
      /* ignore broken job record */
    }
  }
  return jobs;
}

function writeLedger(jobs) {
  const lines = ['app,id,type,file,bytes,sourceTool,toolVersion,model,workflow,prompt,seed,license,createdAt,note'];
  let count = 0;
  for (const e of entries) {
    const job = jobs.get(e.slug);
    if (!job || !existsSync(join(ROOT, job.output))) continue;
    const prompt = promptFor(e);
    const row = [
      e.slug,
      'texture',
      'texture',
      job.output,
      job.bytes,
      'comfyui',
      job.comfyuiVersion ?? '0.50.0',
      MODEL_STRING,
      WORKFLOW_REL,
      prompt,
      job.seed,
      UPSTREAM_LICENSE,
      job.completedAt ?? CREATED_AT,
      `${e.title} 装饰底纹（2D 全面 AI 化 L2）· wallMs=${job.wallMs ?? ''} · 仅装饰层不参与玩法`,
    ];
    lines.push(row.map(csvEscape).join(','));
    count += 1;
  }
  writeFileSync(LEDGER_PATH, `${lines.join('\n')}\n`, 'utf8');
  console.log(`✓ 已写 library/2d/ledger-textures.csv：${count} 条（L2 模板 ${entries.length}）`);
  return count;
}

function generateOne(e) {
  const outRel = `library/2d/${e.slug}/texture.webp`;
  const outAbs = join(ROOT, outRel);
  mkdirSync(dirname(outAbs), { recursive: true });
  const prompt = promptFor(e);
  const seed = 20261231 + e.slug.split('').reduce((s, ch) => s + ch.charCodeAt(0), 0) * 31;
  const tmpPng = join(LIB, `texture-${e.slug}.raw.png`);
  const args = [
    JOB_TOOL,
    '--workflow',
    WORKFLOW_ABS,
    '--out',
    tmpPng,
    '--prompt-text',
    prompt,
    '--seed',
    String(seed),
    '--prefix',
    `specforge/2d/${e.slug}/texture`,
    '--width',
    String(SIZE),
    '--height',
    String(SIZE),
    '--timeout-ms',
    '300000',
    '--poll-ms',
    '1000',
  ];
  const t0 = Date.now();
  const res = spawnSync(process.execPath, args, { cwd: join(ROOT, 'engines', '3d'), encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (res.status !== 0 || !existsSync(tmpPng)) {
    throw new Error(`workflow-job 失败：${(res.stderr || res.stdout || '').trim().slice(0, 500)}`);
  }
  let meta = {};
  try {
    const lines = res.stdout.trim().split(/\r?\n/);
    meta = JSON.parse(lines[lines.length - 1]);
  } catch {
    /* metadata not critical */
  }
  const ff = spawnSync(
    'ffmpeg',
    ['-y', '-loglevel', 'error', '-i', tmpPng, '-vf', `scale=${SIZE}:${SIZE}:force_original_aspect_ratio=decrease:flags=lanczos`, '-c:v', 'libwebp', '-quality', '80', '-compression_level', '6', outAbs],
    { encoding: 'utf8' },
  );
  if (ff.status !== 0 || !existsSync(outAbs)) throw new Error(`ffmpeg WebP 转换失败：${(ff.stderr || '').trim().slice(0, 300)}`);
  const bytes = statSync(outAbs).size;
  const job = {
    slug: e.slug,
    assetId: 'texture',
    ok: true,
    promptId: meta.promptId ?? null,
    seed,
    width: SIZE,
    height: SIZE,
    comfyuiVersion: meta.comfyuiVersion ?? null,
    device: meta.device ?? null,
    queueWaitAndRunMs: meta.queueWaitAndRunMs ?? null,
    wallMs: Date.now() - t0,
    bytes,
    sha256: sha256Of(readFileSync(outAbs)),
    rawPngBytes: statSync(tmpPng).size,
    prompt,
    workflow: WORKFLOW_REL,
    model: MODEL_STRING,
    upstreamLicense: UPSTREAM_LICENSE,
    output: outRel,
    completedAt: CREATED_AT,
  };
  writeFileSync(join(JOBS_DIR, `texture-${e.slug}.json`), `${JSON.stringify(job, null, 2)}\n`, 'utf8');
  try {
    unlinkSync(tmpPng);
  } catch {
    /* raw png not part of ledger */
  }
  return job;
}

function check() {
  const jobs = loadJobs();
  const problems = [];
  let total = 0;
  if (jobs.size !== entries.length) problems.push(`jobs ${jobs.size} ≠ L2 模板 ${entries.length}`);
  for (const e of entries) {
    const job = jobs.get(e.slug);
    const abs = join(ROOT, 'library', '2d', e.slug, 'texture.webp');
    if (!existsSync(abs)) {
      problems.push(`${e.slug}: 缺少 library/2d/${e.slug}/texture.webp`);
      continue;
    }
    const buf = readFileSync(abs);
    total += buf.length;
    if (buf.length > BUDGET_BYTES) problems.push(`${e.slug}: ${buf.length} B 超过单件预算 ${BUDGET_BYTES} B`);
    if (!job) problems.push(`${e.slug}: 缺少 jobs/texture-${e.slug}.json`);
    else {
      if (job.sha256 !== sha256Of(buf)) problems.push(`${e.slug}: sha256 与 jobs 记录不一致`);
      if (job.bytes !== buf.length) problems.push(`${e.slug}: bytes 与 jobs 记录不一致`);
    }
  }
  if (!existsSync(LEDGER_PATH)) problems.push('缺少 library/2d/ledger-textures.csv');
  else {
    const rows = readFileSync(LEDGER_PATH, 'utf8').trim().split(/\r?\n/).slice(1).filter(Boolean);
    if (rows.length !== entries.length) problems.push(`ledger-textures.csv 行数 ${rows.length} ≠ ${entries.length}`);
  }
  if (problems.length) {
    console.error('✗ 2D L2 底纹校验失败：');
    for (const p of problems.slice(0, 25)) console.error(`  - ${p}`);
    if (problems.length > 25) console.error(`  …共 ${problems.length} 项`);
    process.exit(1);
  }
  console.log(`✓ 2D L2 底纹校验通过：${entries.length} 张（5 品类，grid 不加底纹）· ${(total / 1024).toFixed(1)} KB · 全部 ≤ ${BUDGET_BYTES} B`);
}

if (flag('--check')) {
  check();
  process.exit(0);
}
if (flag('--ledger')) {
  writeLedger(loadJobs());
  process.exit(0);
}

const only = opt('--only').split(',').map((s) => s.trim()).filter(Boolean);
const limit = Number(opt('--limit', '0')) || 0;
const force = flag('--force');
const jobs = loadJobs();
const todo = entries
  .filter((e) => (only.length ? only.includes(e.slug) : true))
  .filter((e) => force || !jobs.has(e.slug) || !existsSync(join(ROOT, 'library', '2d', e.slug, 'texture.webp')))
  .slice(0, limit > 0 ? limit : undefined);

console.log(`[2d-textures] 待生成 ${todo.length} / ${entries.length}（已有 ${jobs.size}）· ${CATEGORY_LABEL['merge']}等 5 类`);
let done = 0;
for (const e of todo) {
  try {
    const job = generateOne(e);
    jobs.set(e.slug, job);
    writeLedger(jobs);
    done += 1;
    console.log(`  ✓ [${done}/${todo.length}] ${e.slug} · ${job.bytes} B · ${(job.wallMs / 1000).toFixed(1)} s`);
  } catch (err) {
    console.error(`  ✗ ${e.slug}: ${err.message}`);
    process.exitCode = 1;
    break;
  }
}
writeLedger(loadJobs());
console.log(`[2d-textures] 完成 ${done} 张，账本共 ${loadJobs().size} 张`);
