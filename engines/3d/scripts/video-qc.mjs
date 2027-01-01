#!/usr/bin/env node
/**
 * 3D 引擎 · 片头视频自动质检（1.2.0-β/rc）
 *
 * 无人工验收时，用可复现的客观探针替代人工目检：
 *   1) 对每条已生成的 brief 找到最新 job 记录，核对产物在盘、bytes 与 sha256 与 job 一致；
 *   2) ffprobe 核对编码 / 分辨率 / 帧数 / 帧率 / 时长（与 brief 档位规格一致）；
 *   3) ffmpeg freezedetect + blackdetect 检查无「冻帧（>0.4s）」与「黑场（>0.15s）」；
 *   4) ffmpeg SSIM 对比「成片首帧 vs brief 首帧（横屏启动屏）」，确认首帧锚定（默认门槛 ≥ 0.55，低于记 fail）；
 *   5) 抽 5 帧（0/25/50/75/100%）生成纵向拼版 strip 供人工复看，并写入报告。
 *
 * 用法：node scripts/video-qc.mjs [--tier fast|master] [--slot intro|outro|transition] [--app <slug>] [--report <file>]
 * 报告：docs/probes/2026-12-31-video-qc[-<slot>|-<tier>]-report.json（默认 intro/fast 为 2026-12-31-video-qc-report.json；--check 不写文件时只做校验）
 * 拼版：docs/probes/2026-12-31-video-qc/<app>[-<slot>|-<tier>]-strip.jpg
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BRIEFS = path.join(REPO, 'assets-src', 'video', 'briefs.json');
const JOBS = path.join(REPO, 'assets-src', 'video', 'jobs');
const QC_DIR = path.join(REPO, 'docs', 'probes', '2026-12-31-video-qc');
const args = process.argv.slice(2);
const argVal = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : null;
};
const TIER = argVal('--tier') ?? 'fast';
const SLOT = argVal('--slot') ?? 'intro';
const ONLY_APP = argVal('--app');
const REPORT_SUFFIX = TIER === 'fast' && SLOT === 'intro' ? '' : TIER === 'fast' ? `-${SLOT}` : `-${TIER}`;
const REPORT = argVal('--report') ?? path.join(REPO, 'docs', 'probes', `2026-12-31-video-qc${REPORT_SUFFIX}-report.json`);
const SSIM_MIN = Number(argVal('--ssim-min') ?? 0.55);

const run = (cmd, argv, opts = {}) => {
  const r = spawnSync(cmd, argv, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts });
  if (r.error) throw r.error;
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
};
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

const briefs = JSON.parse(fs.readFileSync(BRIEFS, 'utf8')).briefs;
const items = [];
let failed = 0;

const ffmpegVersion = run('ffmpeg', ['-version']).stdout.split(/\r?\n/)[0] ?? 'unknown';
fs.mkdirSync(QC_DIR, { recursive: true });

for (const brief of briefs) {
  if (brief.slot !== `video:${SLOT}`) continue;
  if (ONLY_APP && brief.app !== ONLY_APP) continue;
  const tierCfg = brief.tiers?.[TIER];
  const reasons = [];
  if (!tierCfg) {
    reasons.push(`brief 缺 tiers.${TIER}`);
    items.push({ id: `${brief.id}/${TIER}`, app: brief.app, ok: false, reasons });
    failed++;
    continue;
  }
  const jobFiles = fs.existsSync(JOBS)
    ? fs
        .readdirSync(JOBS)
        .filter((f) => f.startsWith(`${brief.id}-${TIER}-`) && f.endsWith('.json'))
        .sort()
    : [];
  const jobFile = jobFiles.length ? jobFiles[jobFiles.length - 1] : null;
  let job = null;
  let file = null;
  let bytes = null;
  let digest = null;
  let probe = null;
  let metrics = {};
  let strip = null;
  try {
    if (!jobFile) throw new Error(`未找到 job 记录（${brief.id}-${TIER}-*.json）`);
    job = JSON.parse(fs.readFileSync(path.join(JOBS, jobFile), 'utf8'));
    file = job.output;
    if (!file || !fs.existsSync(file)) throw new Error(`产物不在盘：${file ?? '（job.output 为空）'}`);
    bytes = fs.statSync(file).size;
    digest = sha256(file);
    if (bytes !== job.bytes) reasons.push(`bytes 与 job 不一致（盘 ${bytes} / job ${job.bytes}）`);
    if (digest !== job.sha256) reasons.push(`sha256 与 job 不一致（盘 ${digest.slice(0, 12)}… / job ${String(job.sha256).slice(0, 12)}…）`);

    const pr = run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=codec_name,width,height,pix_fmt,r_frame_rate,avg_frame_rate,nb_read_frames,duration:format=duration,size,bit_rate', '-of', 'json', file]);
    if (pr.status !== 0) throw new Error(`ffprobe 失败：${pr.stderr.trim().slice(0, 300)}`);
    const pj = JSON.parse(pr.stdout);
    const st = pj.streams?.[0] ?? {};
    const fmt = pj.format ?? {};
    const frames = Number(st.nb_read_frames);
    probe = {
      codec: st.codec_name,
      width: st.width,
      height: st.height,
      pixFmt: st.pix_fmt,
      rFrameRate: st.r_frame_rate,
      avgFrameRate: st.avg_frame_rate,
      frames,
      durationSec: Number(Number(fmt.duration ?? st.duration).toFixed(4)),
      sizeBytes: Number(fmt.size),
      bitrate: Number(fmt.bit_rate),
    };
    if (st.codec_name !== 'h264') reasons.push(`编码 ${st.codec_name} ≠ h264`);
    if (st.pix_fmt !== 'yuv420p') reasons.push(`像素格式 ${st.pix_fmt} ≠ yuv420p`);
    if (st.width !== tierCfg.width || st.height !== tierCfg.height) reasons.push(`分辨率 ${st.width}×${st.height} ≠ 规格 ${tierCfg.width}×${tierCfg.height}`);
    if (frames !== tierCfg.frames) reasons.push(`帧数 ${frames} ≠ 规格 ${tierCfg.frames}`);
    if (Math.abs(Number(fmt.duration) - tierCfg.frames / tierCfg.fps) > 0.12) reasons.push(`时长 ${Number(fmt.duration).toFixed(3)}s 偏离 ${tierCfg.frames}/${tierCfg.fps}=${(tierCfg.frames / tierCfg.fps).toFixed(3)}s`);

    // 冻帧 / 黑场
    const fd = run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vf', 'freezedetect=n=-55dB:d=0.4,blackdetect=d=0.15:pix_th=0.10:pic_th=0.98', '-an', '-f', 'null', '-']);
    const fdText = fd.stderr;
    const freezes = [...fdText.matchAll(/freeze_start:\s*([\d.]+)/g)].map((m) => Number(m[1]));
    const freezeDurs = [...fdText.matchAll(/freeze_duration:\s*([\d.]+)/g)].map((m) => Number(m[1]));
    const blacks = [...fdText.matchAll(/black_start:([\d.]+)/g)].map((m) => Number(m[1]));
    const maxFreeze = freezeDurs.length ? Math.max(...freezeDurs) : 0;
    metrics.freezeCount = freezes.length;
    metrics.maxFreezeSec = maxFreeze;
    metrics.blackCount = blacks.length;
    if (freezes.length > 0) reasons.push(`检测到冻帧 ${freezes.length} 处（最长 ${maxFreeze.toFixed(2)}s）`);
    if (blacks.length > 0) reasons.push(`检测到黑场 ${blacks.length} 处`);

    // 首帧锚定：SSIM（成片首帧 vs 横屏启动屏）
    const splash = path.resolve(REPO, '..', '..', brief.firstFrame.sourceAsset);
    const splashFallback = path.join(REPO, 'apps', brief.app, 'public', 'assets', 'ui', 'splash-landscape.webp');
    const splashFile = fs.existsSync(splash) ? splash : splashFallback;
    if (!fs.existsSync(splashFile)) {
      reasons.push(`首帧源图缺失：${splash}`);
    } else {
      const ss = run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-i', splashFile, '-lavfi', `[0:v]trim=end_frame=1,scale=${tierCfg.width}:${tierCfg.height},format=yuv420p[a];[1:v]scale=${tierCfg.width}:${tierCfg.height},format=yuv420p[b];[a][b]ssim`, '-frames:v', '1', '-f', 'null', '-']);
      const m = ss.stderr.match(/All:([\d.]+)/);
      metrics.ssimFirstFrame = m ? Number(m[1]) : null;
      if (metrics.ssimFirstFrame === null) reasons.push('首帧 SSIM 无法计算');
      else if (metrics.ssimFirstFrame < SSIM_MIN) reasons.push(`首帧 SSIM ${metrics.ssimFirstFrame.toFixed(3)} < 门槛 ${SSIM_MIN}`);
    }

    // 5 帧纵向拼版（0/12/24/36/48 帧 → 4×5 拼版行）
    const stripSuffix = TIER === 'fast' && SLOT === 'intro' ? '' : TIER === 'fast' ? `-${SLOT}` : `-${TIER}`;
    const stripRel = `docs/probes/2026-12-31-video-qc/${brief.app}${stripSuffix}-strip.jpg`;
    strip = path.join(REPO, stripRel);
    const stp = run('ffmpeg', ['-y', '-v', 'error', '-i', file, '-vf', `select='not(mod(n,${Math.max(1, Math.round(tierCfg.frames / 5))}))',scale=416:-1,tile=1x5`, '-frames:v', '1', '-q:v', '3', strip]);
    if (stp.status !== 0 || !fs.existsSync(strip)) reasons.push(`拼版生成失败：${stp.stderr.trim().slice(0, 160)}`);
  } catch (err) {
    reasons.push(String(err?.message ?? err));
  }

  const ok = reasons.length === 0;
  if (!ok) failed++;
  items.push({
    id: `${brief.id}/${TIER}`,
    app: brief.app,
    title: brief.title,
    tier: TIER,
    file,
    job: jobFile,
    bytes,
    sha256: digest,
    probe,
    metrics,
    strip: strip ? path.relative(REPO, strip).replace(/\\/g, '/') : null,
    ok,
    reasons,
  });
  const s = items[items.length - 1];
  if (ok) {
    console.log(`  ✓ ${brief.app.padEnd(13)} ${String(bytes).padStart(9)} B · ${probe.width}×${probe.height} · ${probe.frames}f@${(probe.frames / probe.durationSec).toFixed(2)}fps · SSIM ${metrics.ssimFirstFrame?.toFixed(3)} · freeze 0 · black 0`);
  } else {
    console.log(`  ✗ ${brief.app.padEnd(13)} ${reasons.join('；')}`);
  }
}

const report = {
  schemaVersion: '1.0',
  generatedAt: new Date().toISOString(),
  tier: TIER,
  slot: SLOT,
  ffmpegVersion,
  thresholds: { ssimFirstFrameMin: SSIM_MIN, freezeMinSec: 0.4, blackMinSec: 0.15 },
  summary: { total: items.length, ok: items.length - failed, failed, allOk: failed === 0 },
  items,
};
if (!args.includes('--check')) {
  fs.mkdirSync(path.dirname(REPORT), { recursive: true });
  fs.writeFileSync(REPORT, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
}
console.log(`[video-qc] ${SLOT}/${TIER} ${report.summary.ok}/${report.summary.total} 通过${args.includes('--check') ? '（--check 不写报告）' : ` → ${path.relative(REPO, REPORT).replace(/\\/g, '/')}`}`);
if (failed > 0) process.exitCode = 1;
