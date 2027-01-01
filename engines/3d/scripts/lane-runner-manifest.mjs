#!/usr/bin/env node
// 生成 apps/lane-runner/assets.manifest.json（汇总 Blender 模型 / ComfyUI 出图 / 程序化音频 / 图标与启动屏）并同步 docs/assets-ledger.csv。
// 用法：node scripts/lane-runner-manifest.mjs

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const appDir = join(root, 'apps', 'lane-runner');
const CREATED = '2026-12-27';
const COMFY_MODEL = 'z_image_turbo_int8_convrot.safetensors + qwen_3_4b.safetensors + ae.safetensors';
const COMFY_WORKFLOW = 'assets-src/lane-runner/comfy/workflows/z-image-lane-runner.json';

const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const fileInfo = (rel) => {
  const abs = join(appDir, rel);
  if (!existsSync(abs)) throw new Error(`missing asset file: apps/lane-runner/${rel}`);
  return { bytes: statSync(abs).size };
};
const appFile = (publicRel) => `public/${publicRel.replace(/^\/+/, '')}`;

const blenderStats = readJson('assets-src/lane-runner/blender/build-stats.json');
const comfySpec = readJson('assets-src/lane-runner/comfy/jobs/comfy-jobs.json');
const comfyJobs = readJson('assets-src/lane-runner/comfy/jobs/jobs.json');
const jobsById = new Map((comfyJobs.jobs ?? []).map((j) => [j.id, j]));
const specById = new Map((comfySpec.jobs ?? []).map((j) => [j.id, j]));
const audioManifest = readJson('assets-src/lane-runner/audio/sfx-manifest.json');

const entries = [];

// ---- Blender 模型 ----
const notesByModel = {
  'char-runner': '原创主角跑者 分件：Torso/Head/ArmL/ArmR/LegL/LegR/Scarf 供运行时程序动画',
  'obstacle-block': '实心货箱路障 只能换道绕开 疾风可撞碎',
  'obstacle-hurdle': '矮栏 青色顶轨表示可跳跃越过',
  'obstacle-beam': '横梁 粉红警示条表示需滑铲穿过',
  'pickup-coin': '六边形能量币 运行时 InstancedPool 实例化',
  'pickup-shield': '护盾道具 最多叠加 2 层',
  'pickup-magnet': '磁铁道具 8 秒吸取金币',
  'env-city': '霓虹城 36m 场景块 含 2 张 ComfyUI 生成招牌纹理（tex-neon-sign-a/b）与楼群/灯带/龙门架',
  'env-canyon': '赤岩峡谷 36m 场景块',
  'env-snow': '极光雪原 36m 场景块',
};
for (const m of blenderStats.models) {
  const appRel = m.glb.replace(/^apps\/lane-runner\//, '');
  const info = fileInfo(appRel);
  entries.push({
    id: m.name,
    type: 'model',
    file: m.glb.replace(/^apps\/lane-runner\//, ''),
    bytes: info.bytes,
    sourceTool: 'blender',
    toolVersion: 'Blender 5.3.1',
    model: `${m.name}.blend`,
    workflow: '',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `${notesByModel[m.name] ?? '原创模型'}；tris=${m.triangles}；src=assets-src/lane-runner/blender/${m.name}.blend`,
  });
}

// ---- ComfyUI 生成（招牌纹理 / 启动屏 / 图标） ----
function addComfy({ id, type, publicRel, jobId, note, derived = false, license = 'Apache-2.0' }) {
  const job = jobsById.get(jobId);
  const spec = specById.get(jobId);
  if (!job || job.ok !== true || !spec) throw new Error(`comfy job not ok: ${jobId}`);
  const rel = appFile(publicRel);
  const info = fileInfo(rel);
  entries.push({
    id,
    type,
    file: rel,
    bytes: info.bytes,
    sourceTool: 'comfyui',
    toolVersion: `ComfyUI 0.50.0${derived ? ' + Pillow 13.0.0' : ''}`,
    model: COMFY_MODEL,
    workflow: COMFY_WORKFLOW,
    prompt: String(spec.prompt).replace(/,/g, '，').replace(/\s+/g, ' '),
    seed: String(job.seed),
    license,
    createdAt: CREATED,
    note,
  });
}

addComfy({ id: 'tex-neon-sign-a', type: 'texture', publicRel: 'assets/textures/tex-neon-sign-a.jpg', jobId: 'tex-neon-sign-a', note: '1024x1024 JPEG；同时嵌入 env-city.glb；模型全部 approved（宽松商用 输出无限制）' });
addComfy({ id: 'tex-neon-sign-b', type: 'texture', publicRel: 'assets/textures/tex-neon-sign-b.jpg', jobId: 'tex-neon-sign-b', note: '1024x1024 JPEG；同时嵌入 env-city.glb；模型全部 approved（宽松商用 输出无限制）' });
addComfy({ id: 'splash-portrait', type: 'splash', publicRel: 'assets/ui/splash-portrait.webp', jobId: 'splash-portrait', derived: true, note: '1170x2532 WebP（Pillow 缩放）；启动屏与主菜单背景' });
addComfy({ id: 'splash-landscape', type: 'splash', publicRel: 'assets/ui/splash-landscape.webp', jobId: 'splash-landscape', derived: true, note: '2532x1170 WebP（Pillow 缩放）；横屏启动屏' });
addComfy({ id: 'icon-512', type: 'icon', publicRel: 'icons/icon-512.png', jobId: 'icon-master', derived: true, note: '512x512 圆角透明角；由 icon-master 裁剪缩放加圆角蒙版' });
addComfy({ id: 'icon-192', type: 'icon', publicRel: 'icons/icon-192.png', jobId: 'icon-master', derived: true, note: '192x192 圆角透明角' });
addComfy({ id: 'icon-maskable-512', type: 'icon', publicRel: 'icons/icon-maskable-512.png', jobId: 'icon-master', derived: true, note: '512x512 全幅出血 maskable 安全区 80%' });
addComfy({ id: 'apple-touch-icon', type: 'icon', publicRel: 'icons/apple-touch-icon.png', jobId: 'icon-master', derived: true, note: '180x180 不透明方形 iOS 自行切圆角' });

// ---- 程序化音频 ----
const audioTool = 'Python 3.13.16 + numpy 2.5.5 + ffmpeg 9.0.1';
for (const [id, meta] of Object.entries(audioManifest.bgm)) {
  const rel = appFile(`assets/audio/${meta.file}`);
  const info = fileInfo(rel);
  entries.push({
    id,
    type: 'bgm',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: audioTool,
    model: '',
    workflow: '',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `原创程序化合成 BGM；${meta.seconds}s 无缝循环；rms=${meta.rms}；src=assets-src/lane-runner/audio/synth_audio.py`,
  });
}
for (const [cue, meta] of Object.entries(audioManifest.sfx)) {
  const rel = appFile(`assets/audio/${meta.file}`);
  const info = fileInfo(rel);
  entries.push({
    id: `sfx-${cue}`,
    type: 'sfx',
    file: rel,
    bytes: info.bytes,
    sourceTool: 'procedural',
    toolVersion: audioTool,
    model: '',
    workflow: '',
    prompt: '',
    seed: '',
    license: 'CC0-1.0',
    createdAt: CREATED,
    note: `语义 cue ${cue}；${meta.seconds}s；原创程序化合成`,
  });
}

// ---- 0.16.0 视觉升级：派生法线贴图（<tex>-normal.jpg，512² OpenGL Y+，CC0-1.0 / procedural）----
const gameVersion = readJson('package.json').version;
const NORMAL_CREATED = '2026-12-29';
{
  const texDirAbs = join(appDir, 'public', 'assets', 'textures');
  if (existsSync(texDirAbs)) {
    for (const f of readdirSync(texDirAbs).filter((n) => n.endsWith('-normal.jpg')).sort()) {
      const base = f.replace(/-normal\.jpg$/, '');
      if (!entries.some((e) => e.id === base)) continue;
      const rel = appFile(`assets/textures/${f}`);
      const info = fileInfo(rel);
      entries.push({
        id: `${base}-normal`,
        type: 'texture',
        file: rel,
        bytes: info.bytes,
        sourceTool: 'procedural',
        toolVersion: 'Python 3.13.16 + numpy 2.5.5 + Pillow 13.0.0',
        model: 'tools/comfy/derive_normal.py（同源基色亮度高度场 → 周期中心差分切线法线）',
        workflow: 'assets-src/lane-runner/process_comfy.py',
        prompt: '',
        seed: '',
        license: 'CC0-1.0',
        createdAt: NORMAL_CREATED,
        note: `派生法线贴图 512²（OpenGL Y+）；由 ${base}.jpg 亮度高度场派生，经 Blender Normal Map 节点嵌入 GLB；src=tools/comfy/derive_normal.py`,
      });
    }
  }
}

const manifest = {
  app: 'lane-runner',
  gameVersion,
  generatedAt: CREATED,
  licenseNote: 'Blender 模型与程序化音频为本项目原创（CC0-1.0）；ComfyUI 出图全部由 docs/data/model-licenses.csv 中 approved 的宽松商用模型生成（ZF license Apache-2.0 等 输出无使用限制）。',
  entries,
};
const manifestPath = join(appDir, 'assets.manifest.json');
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

// ---- docs/assets-ledger.csv（表头固定 14 列；字段里的半角逗号/换行替换为全角，避免破坏逐行 split(',') 门禁） ----
const HEADER = 'app,id,type,file,bytes,sourceTool,toolVersion,model,workflow,prompt,seed,license,createdAt,note';
const clean = (v) => String(v ?? '').replace(/,/g, '，').replace(/\r?\n/g, ' ').trim();
const rows = entries.map((e) =>
  [manifest.app, e.id, e.type, e.file, e.bytes, e.sourceTool, e.toolVersion, e.model, e.workflow, e.prompt, e.seed, e.license, e.createdAt, clean(e.note)]
    .map((v, i) => (i === 3 ? clean(v) : clean(v)))
    .join(','),
);
// 保留其它 app 的旧行（当前只有 lane-runner）
const ledgerPath = join(root, 'docs', 'assets-ledger.csv');
let otherRows = [];
if (existsSync(ledgerPath)) {
  const lines = readFileSync(ledgerPath, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).slice(1).filter((l) => l.trim() && !l.startsWith(`${manifest.app},`));
  otherRows = lines;
}
writeFileSync(ledgerPath, [HEADER, ...rows, ...otherRows].join('\n') + '\n', 'utf8');

// ---- public/sw-assets.json（Service Worker 预缓存清单：public/ 下全部发布资产，相对路径 './...'） ----
const swAssets = entries
  .map((e) => e.file.replace(/^public\//, ''))
  .filter((rel) => rel.length > 0 && existsSync(join(appDir, 'public', rel)))
  .sort()
  .map((rel) => `./${rel}`);
writeFileSync(join(appDir, 'public', 'sw-assets.json'), `${JSON.stringify(swAssets, null, 2)}\n`, 'utf8');

const total = entries.reduce((a, e) => a + e.bytes, 0);
console.log(`[lane-manifest] entries=${entries.length} bytes=${total} (${(total / 1048576).toFixed(2)} MB) → apps/lane-runner/assets.manifest.json + docs/assets-ledger.csv + public/sw-assets.json (${swAssets.length} precache urls)`);
