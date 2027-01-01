#!/usr/bin/env node
/**
 * SpecForge · 2D 全面 AI 化 · L0 主视觉（key art）生产线（阶段 D / P1–P2）
 *
 * 上游：Z-Image-Turbo int8（Apache-2.0，已登记 engines/3d/docs/data/model-licenses.csv 且 20 approved），
 * 通过本地 ComfyUI 0.50.0（127.0.0.1:8188）跑 Z-Image 工作流；工作流与运行记录都在根仓 library/2d/。
 * 输出：library/2d/<slug>/keyart.webp（1024×1024 WebP q82）+ library/2d/jobs/<slug>.json + library/2d/ledger.csv。
 * 素材独立成库（不写进 engines/2d，2D 引擎 0.34.0 的 46 项未提交改动保持原样）；assetforge 目录与署名由
 * scripts/build-assetforge.mjs 统一签发（2D 命名空间，对外 CC BY 4.0）。
 *
 * 用法：
 *   node scripts/build-2d-ai-assets.mjs --briefs              从 catalog/catalog.json 生成 library/2d/briefs.json（123 条）
 *   node scripts/build-2d-ai-assets.mjs [--only a,b] [--limit N] [--force]   生成缺失（或全部）key art 并更新账本
 *   node scripts/build-2d-ai-assets.mjs --ledger              仅按现有 jobs 重写 ledger.csv
 *   node scripts/build-2d-ai-assets.mjs --check               校验 briefs / ledger / 文件 / sha256 与 jobs 一致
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
const BRIEFS_PATH = join(LIB, 'briefs.json');
const LEDGER_PATH = join(LIB, 'ledger.csv');
const WORKFLOW_REL = 'library/2d/workflows/z-image-2d.json';
const WORKFLOW_ABS = join(ROOT, WORKFLOW_REL);
const JOB_TOOL = join(ROOT, 'engines', '3d', 'tools', 'comfy', 'workflow-job.mjs');
const MODEL_STRING = 'z_image_turbo_int8_convrot.safetensors + qwen_3_4b.safetensors + ae.safetensors';
const UPSTREAM_LICENSE = 'Apache-2.0';
const CREATED_AT = '2026-12-31';
const SIZE = 1024;
const BUDGET_BYTES = 260000;

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const opt = (name, fallback = '') => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : fallback;
};

const catalog = JSON.parse(readFileSync(join(ROOT, 'catalog', 'catalog.json'), 'utf8'));
const entries = catalog.entries.filter((e) => e.engine === '2d');

const STYLE_BY_CATEGORY = {
  merge: '极简扁平矢量插画，柔和马卡龙配色，干净通透，留白舒适',
  arcade: '高饱和霓虹街机插画，动感光效与速度线，赛博都市与复古街机氛围，冲击力强',
  grid: '清爽现代扁平插画，柔和渐变光影，几何晶体与宝石元素，精致耐看',
  board: '精致东方棋盘美学，木纹与玉石质感，温润光影，典雅安静',
  quiz: '活泼知识问答插画，明亮配色，书本、灯泡与星芒元素，亲和力强',
  casual: '温暖治愈系手绘插画，柔和粉彩，生活小物与轻松氛围，细腻柔和',
};
const MOTIF_BY_CATEGORY = {
  merge: '奶油白、蜜桃粉、薄荷绿与淡蓝的圆角方块像软糖一样层叠漂浮在柔和渐变空间里，微微发光，柔和体积光，景深虚化',
  arcade: '霓虹灯带、速度光线与几何光轨在夜色中交错，青色与粉红霓虹光晕，远处城市剪影虚化，镜头光斑',
  grid: '晶莹的宝石、圆润方块与几何晶体悬浮在柔和渐变背景中，光斑与折射高光，景深虚化',
  board: '木纹、玉石棋子与细腻织物纹理的抽象静物，暖光斜照，典雅安静，景深虚化',
  quiz: '漂浮的书页、发光灯泡、星芒与彩色铅笔的抽象插画，明亮柔和配色，纸感纹理',
  casual: '治愈系生活小物（咖啡杯、花束、毛线球、绿植、烘焙点心）的抽象拼贴，柔和粉彩与温暖日光',
};

function buildBriefs() {
  const briefs = entries.map((e, i) => {
    const style = STYLE_BY_CATEGORY[e.category.id] ?? '精致扁平插画，高级配色，构图饱满';
    const motif = MOTIF_BY_CATEGORY[e.category.id] ?? '柔和渐变与几何色块层叠，光斑景深';
    // 刻意不写模板标题 / 标语 / 摘要（含中文词与数字会诱导模型把文字、棋盘或 UI 画进画面）
    const prompt =
      `正方形装饰抽象背景插画，用作游戏开始页底图：${style}。` +
      `画面元素：${motif}。构图饱满、主体偏虚、四周透气留白、柔和景深、细腻质感、高级配色、高完成度。` +
      `纯装饰插画；绝对不出现任何文字、汉字、字母、数字、符号、标志、棋盘格、屏幕、手机、电子设备、界面、按钮或水印。`;
    return {
      assetId: 'keyart',
      id: `2d:${e.slug}:keyart`,
      slug: e.slug,
      title: e.title,
      titleEn: e.titleEn ?? '',
      category: e.category.label,
      categoryId: e.category.id,
      tags: e.tags ?? [],
      style,
      prompt,
      negativePrompt: '文字，水印，签名，UI 截图，低清晰度，模糊，畸变',
      size: [SIZE, SIZE],
      seed: 20261231 + i * 17,
      model: MODEL_STRING,
      workflow: WORKFLOW_REL,
      budgetBytes: BUDGET_BYTES,
      output: `library/2d/${e.slug}/keyart.webp`,
    };
  });
  writeFileSync(
    BRIEFS_PATH,
    `${JSON.stringify(
      {
        schemaVersion: '1.0',
        name: 'SpecForge 2D AI 素材 Briefs（L0 主视觉）',
        generatedBy: 'scripts/build-2d-ai-assets.mjs --briefs',
        note: '每条 brief 对应 2D 模板的一张 1024×1024 主视觉（Z-Image-Turbo，Apache-2.0）；只做开始页 / 背景美观层，不参与玩法判定。',
        counts: { templates: briefs.length, assets: briefs.length },
        briefs,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
  console.log(`✓ 已生成 library/2d/briefs.json：${briefs.length} 条（2D 模板 × keyart）`);
}

function readBriefs() {
  if (!existsSync(BRIEFS_PATH)) {
    console.error('✗ 缺少 library/2d/briefs.json，先跑 node scripts/build-2d-ai-assets.mjs --briefs');
    process.exit(1);
  }
  return JSON.parse(readFileSync(BRIEFS_PATH, 'utf8')).briefs;
}

const csvEscape = (v) => {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
const sha256Of = (buf) => createHash('sha256').update(buf).digest('hex');

function loadJobs() {
  const jobs = new Map();
  if (!existsSync(JOBS_DIR)) return jobs;
  for (const f of readdirSync(JOBS_DIR)) {
    if (!f.endsWith('.json')) continue;
    // L2 底纹 job 共用 library/2d/jobs/ 目录（文件名 texture-<slug>.json、assetId=texture、slug 与模板同名），
    // 不能覆盖 L0 keyart job（否则 2048 等同名模板的 bytes / sha256 会与底纹 job 比对而误报）。
    if (f.startsWith('texture-')) continue;
    try {
      const j = JSON.parse(readFileSync(join(JOBS_DIR, f), 'utf8'));
      if (j && j.slug && j.assetId !== 'texture') jobs.set(j.slug, j);
    } catch {
      /* ignore broken job record; generation will redo */
    }
  }
  return jobs;
}

function writeLedger(briefs, jobs) {
  const lines = ['app,id,type,file,bytes,sourceTool,toolVersion,model,workflow,prompt,seed,license,createdAt,note'];
  let count = 0;
  for (const b of briefs) {
    const job = jobs.get(b.slug);
    const abs = join(ROOT, b.output);
    if (!job || !existsSync(abs)) continue;
    const st = statSync(abs);
    const row = [
      b.slug,
      'keyart',
      'keyart',
      b.output,
      st.size,
      'comfyui',
      job.comfyuiVersion ?? '0.50.0',
      b.model,
      b.workflow,
      b.prompt,
      b.seed,
      UPSTREAM_LICENSE,
      job.completedAt ?? CREATED_AT,
      `${b.title} 主视觉（2D 全面 AI 化 L0）· wallMs=${job.wallMs ?? ''} · 原始 PNG 未入库`,
    ];
    lines.push(row.map(csvEscape).join(','));
    count += 1;
  }
  writeFileSync(LEDGER_PATH, `${lines.join('\n')}\n`, 'utf8');
  console.log(`✓ 已写 library/2d/ledger.csv：${count} 条（2D 模板 ${briefs.length} 中已有 key art 的）`);
}

function generateOne(brief) {
  const outAbs = join(ROOT, brief.output);
  mkdirSync(dirname(outAbs), { recursive: true });
  const tmpPng = join(LIB, `${brief.slug}.raw.png`);
  const prefix = `specforge/2d/${brief.slug}/keyart`;
  const args = [
    JOB_TOOL,
    '--workflow',
    WORKFLOW_ABS,
    '--out',
    tmpPng,
    '--prompt-text',
    brief.prompt,
    '--seed',
    String(brief.seed),
    '--prefix',
    prefix,
    '--width',
    String(brief.size[0]),
    '--height',
    String(brief.size[1]),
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
    /* stdout metadata not critical */
  }
  const ff = spawnSync(
    'ffmpeg',
    ['-y', '-loglevel', 'error', '-i', tmpPng, '-vf', `scale=${SIZE}:${SIZE}:force_original_aspect_ratio=decrease:flags=lanczos`, '-c:v', 'libwebp', '-quality', '82', '-compression_level', '6', outAbs],
    { encoding: 'utf8' },
  );
  if (ff.status !== 0 || !existsSync(outAbs)) throw new Error(`ffmpeg WebP 转换失败：${(ff.stderr || '').trim().slice(0, 300)}`);
  const bytes = statSync(outAbs).size;
  const job = {
    slug: brief.slug,
    assetId: brief.assetId,
    ok: true,
    promptId: meta.promptId ?? null,
    seed: brief.seed,
    width: SIZE,
    height: SIZE,
    comfyuiVersion: meta.comfyuiVersion ?? null,
    device: meta.device ?? null,
    queueWaitAndRunMs: meta.queueWaitAndRunMs ?? null,
    wallMs: Date.now() - t0,
    bytes,
    sha256: sha256Of(readFileSync(outAbs)),
    rawPngBytes: statSync(tmpPng).size,
    prompt: brief.prompt,
    workflow: brief.workflow,
    model: MODEL_STRING,
    upstreamLicense: UPSTREAM_LICENSE,
    output: brief.output,
    completedAt: CREATED_AT,
  };
  writeFileSync(join(JOBS_DIR, `${brief.slug}.json`), `${JSON.stringify(job, null, 2)}\n`, 'utf8');
  try {
    unlinkSync(tmpPng);
  } catch {
    /* 原始 PNG 留作排查；WebP 已入库，PNG 不计入账本 */
  }
  return job;
}

function check(briefs, jobs) {
  const problems = [];
  if (briefs.length !== entries.length) problems.push(`briefs 条数 ${briefs.length} ≠ 2D 模板数 ${entries.length}`);
  for (const b of briefs) {
    const abs = join(ROOT, b.output);
    const job = jobs.get(b.slug);
    if (!existsSync(abs)) {
      problems.push(`${b.slug}: 缺少 ${b.output}`);
      continue;
    }
    const buf = readFileSync(abs);
    if (buf.length > b.budgetBytes) problems.push(`${b.slug}: ${buf.length} B 超过单件预算 ${b.budgetBytes} B`);
    if (job && job.sha256 !== sha256Of(buf)) problems.push(`${b.slug}: sha256 与 jobs 记录不一致`);
    if (job && job.bytes !== buf.length) problems.push(`${b.slug}: bytes 与 jobs 记录不一致`);
    if (!job) problems.push(`${b.slug}: 缺少 jobs/${b.slug}.json`);
  }
  if (problems.length) {
    console.error('✗ 2D AI 素材校验失败：');
    for (const p of problems.slice(0, 20)) console.error(`  - ${p}`);
    if (problems.length > 20) console.error(`  …共 ${problems.length} 项`);
    process.exit(1);
  }
  const total = briefs.reduce((s, b) => s + statSync(join(ROOT, b.output)).size, 0);
  console.log(`✓ 2D AI 素材校验通过：${briefs.length} 张 key art · ${(total / 1024 / 1024).toFixed(2)} MB · 全部 ≤ ${BUDGET_BYTES} B`);
}

if (flag('--briefs')) {
  buildBriefs();
  process.exit(0);
}
const briefs = readBriefs();
const jobs = loadJobs();
if (flag('--check')) {
  check(briefs, jobs);
  process.exit(0);
}
if (flag('--ledger')) {
  writeLedger(briefs, jobs);
  process.exit(0);
}

const only = opt('--only').split(',').map((s) => s.trim()).filter(Boolean);
const limit = Number(opt('--limit', '0')) || 0;
const force = flag('--force');
const todo = briefs
  .filter((b) => (only.length ? only.includes(b.slug) : true))
  .filter((b) => force || !jobs.has(b.slug) || !existsSync(join(ROOT, b.output)))
  .slice(0, limit > 0 ? limit : undefined);

console.log(`[2d-ai-assets] 待生成 ${todo.length} / ${briefs.length}（已有 ${jobs.size}）`);
let done = 0;
for (const b of todo) {
  try {
    const job = generateOne(b);
    jobs.set(b.slug, job);
    writeLedger(briefs, jobs);
    done += 1;
    console.log(`  ✓ [${done}/${todo.length}] ${b.slug} · ${job.bytes} B · ${(job.wallMs / 1000).toFixed(1)} s`);
  } catch (err) {
    console.error(`  ✗ ${b.slug}: ${err.message}`);
    process.exitCode = 1;
    break;
  }
}
writeLedger(briefs, jobs);
console.log(`[2d-ai-assets] 完成 ${done} 张，账本共 ${loadJobs().size} 张`);
